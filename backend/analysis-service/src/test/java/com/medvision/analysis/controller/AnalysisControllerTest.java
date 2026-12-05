package com.medvision.analysis.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medvision.analysis.client.AiInferenceClient;
import com.medvision.analysis.client.ExamClient;
import com.medvision.analysis.client.PatientClient;
import com.medvision.analysis.dto.AiExplainRequest;
import com.medvision.analysis.dto.AiExplainResponse;
import com.medvision.analysis.dto.AiPredictRequest;
import com.medvision.analysis.dto.AiPredictResponse;
import com.medvision.analysis.dto.AiReferenceDto;
import com.medvision.analysis.dto.AiVerifyRequest;
import com.medvision.analysis.dto.AiVerifyResponse;
import com.medvision.analysis.dto.AnalysisCompletedEvent;
import com.medvision.analysis.dto.ExamSummaryDto;
import com.medvision.analysis.dto.ModelEvaluationResponse;
import com.medvision.analysis.dto.PatientSummaryDto;
import com.medvision.analysis.repository.AIResultRepository;
import com.medvision.analysis.repository.IdempotencyRecordRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import org.springframework.http.MediaType;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.analysis.async-rag=false")
@AutoConfigureMockMvc
class AnalysisControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AIResultRepository resultRepository;

    @Autowired
    private IdempotencyRecordRepository idempotencyRepository;

    @MockitoBean
    private ExamClient examClient;

    @MockitoBean
    private PatientClient patientClient;

    @MockitoBean
    private AiInferenceClient aiInferenceClient;

    @MockitoBean
    private RabbitTemplate rabbitTemplate;

    @BeforeEach
    void cleanDb() {
        idempotencyRepository.deleteAll();
        resultRepository.deleteAll();
    }

    @Test
    void analyzeOrchestratesServicesEnforcesIdempotenceAndPublishesEvent() throws Exception {
        when(examClient.getExamById(10L)).thenReturn(
                new ExamSummaryDto(10L, 1L, Instant.now(), "CHEST_XRAY", "Fièvre", "READY_FOR_ANALYSIS", 55L));
        when(examClient.getImageBytes(55L)).thenReturn(new byte[]{1, 2, 3, 4});
        when(aiInferenceClient.predict(any(AiPredictRequest.class))).thenReturn(
                new AiPredictResponse(
                        "PNEUMONIA",
                        0.9312,
                        "legacy_cnn",
                        "v1.0",
                        "COMPLETED",
                        "base64img",
                        "lower-right",
                        List.of(
                                new ModelEvaluationResponse("CNN", "PNEUMONIA", 0.9312, "COMPLETED", null),
                                new ModelEvaluationResponse("ViT", null, null, "UNAVAILABLE", "Poids ViT entraînés indisponibles."),
                                new ModelEvaluationResponse("XGBoost", "NORMAL", 0.812, "COMPLETED", null)
                        )));
        when(aiInferenceClient.explain(any(AiExplainRequest.class))).thenReturn(
                new AiExplainResponse(
                        "PNEUMONIA",
                        0.9312,
                        "Le modèle prédit une suspicion de PNEUMONIE (93.1%) [D01]. Prototype académique [D16].",
                        List.of("D01", "D16"),
                        List.of(
                                new AiReferenceDto("D01", "Pneumonie bactérienne", "Radiopaedia", "clinical", "Opacité alvéolaire...", 1, 0.91),
                                new AiReferenceDto("D16", "Avertissement médical", "MedVision", "disclaimer", "Prototype académique...", 2, 0.0)
                        ),
                        "llm_rag",
                        "Analyse indicative générée par l'IA, soumise à validation médicale."
                ));
        when(aiInferenceClient.verify(any(AiVerifyRequest.class))).thenReturn(
                new AiVerifyResponse("VERIFIED", 2, 0, 2, 1.0, "deterministic_grounding"));
        when(patientClient.getPatientById(1L)).thenReturn(
                new PatientSummaryDto(1L, "P-11112222", "Nadia", "Kabbaj", 1990, "F", false));
        when(patientClient.getPatientCount()).thenReturn(Map.of("total", 4L));
        when(examClient.getExamCount()).thenReturn(Map.of("total", 6L));

        MvcResult first = mockMvc.perform(post("/api/exams/10/analyze")
                        .header("Idempotency-Key", "idem-001"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.prediction").value("PNEUMONIA"))
                .andExpect(jsonPath("$.confidence").value(0.9312))
                .andExpect(jsonPath("$.modelName").value("legacy_cnn"))
                .andExpect(jsonPath("$.explanationMode").value("llm_rag"))
                .andExpect(jsonPath("$.verificationStatus").value("VERIFIED"))
                .andExpect(jsonPath("$.references.length()").value(2))
                .andExpect(jsonPath("$.citations[0]").value("D01"))
                .andExpect(jsonPath("$.modelEvaluations[0].modelName").value("CNN"))
                .andExpect(jsonPath("$.modelEvaluations[1].status").value("UNAVAILABLE"))
                .andExpect(jsonPath("$.modelEvaluations[2].confidence").value(0.812))
                .andReturn();

        JsonNode created = objectMapper.readTree(first.getResponse().getContentAsString());
        long resultId = created.get("id").asLong();

        // Replay with identical key must return existing result (200) + Idempotent-Replay header without re-running AI inference
        mockMvc.perform(post("/api/exams/10/analyze")
                        .header("Idempotency-Key", "idem-001"))
                .andExpect(status().isOk())
                .andExpect(header().string("Idempotent-Replay", "true"))
                .andExpect(jsonPath("$.id").value(resultId));

        // Calling analyze on same exam with a different key must also return existing completed analysis (no duplicate run)
        mockMvc.perform(post("/api/exams/10/analyze")
                        .header("Idempotency-Key", "idem-other"))
                .andExpect(status().isOk())
                .andExpect(header().string("Idempotent-Replay", "true"))
                .andExpect(jsonPath("$.id").value(resultId));

        mockMvc.perform(get("/api/exams/10/results"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(resultId));

        verify(aiInferenceClient, times(1)).predict(any(AiPredictRequest.class));
        verify(aiInferenceClient, times(1)).explain(any(AiExplainRequest.class));
        verify(aiInferenceClient, times(1)).verify(any(AiVerifyRequest.class));
        verify(rabbitTemplate, times(1))
                .convertAndSend(anyString(), anyString(), any(AnalysisCompletedEvent.class));
        verify(examClient, times(1)).updateStatus(eq(10L), eq("ANALYZED"));

        // Reusing key on another exam must return 409 Conflict
        mockMvc.perform(post("/api/exams/11/analyze")
                        .header("Idempotency-Key", "idem-001"))
                .andExpect(status().isConflict());

        // Aggregation endpoint combines result + exam + patient
        mockMvc.perform(get("/api/results/{id}/details", resultId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.id").value(resultId))
                .andExpect(jsonPath("$.exam.id").value(10))
                .andExpect(jsonPath("$.patient.patientCode").value("P-11112222"))
                .andExpect(jsonPath("$.result.modelEvaluations.length()").value(3))
                .andExpect(jsonPath("$.result.modelEvaluations[2].modelName").value("XGBoost"))
                .andExpect(jsonPath("$.warnings.length()").value(0))
                .andExpect(jsonPath("$.partial").value(false));

        // Dashboard summary (and /api/dashboard alias) reflects counts
        mockMvc.perform(get("/api/dashboard/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAnalyses").value(1))
                .andExpect(jsonPath("$.pneumoniaCount").value(1))
                .andExpect(jsonPath("$.totalPatients").value(4))
                .andExpect(jsonPath("$.totalExams").value(6));

        mockMvc.perform(get("/api/dashboard"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAnalyses").value(1))
                .andExpect(jsonPath("$.totalExams").value(6));
    }

    @Test
    void detailsGracefullyDegradesWhenPatientServiceIsDown() throws Exception {
        when(examClient.getExamById(20L)).thenReturn(
                new ExamSummaryDto(20L, 2L, Instant.now(), "CHEST_XRAY", "Contrôle", "READY_FOR_ANALYSIS", 66L));
        when(examClient.getImageBytes(66L)).thenReturn(new byte[]{5, 6, 7});
        when(aiInferenceClient.predict(any(AiPredictRequest.class))).thenReturn(
                new AiPredictResponse("NORMAL", 0.985, "resnet18", "v1.0", "COMPLETED", "hm", "center"));
        when(patientClient.getPatientById(2L)).thenThrow(new IllegalStateException("patient-service down"));

        MvcResult created = mockMvc.perform(post("/api/exams/20/analyze"))
                .andExpect(status().isCreated())
                .andReturn();

        long resultId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(get("/api/results/{id}/details", resultId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.prediction").value("NORMAL"))
                .andExpect(jsonPath("$.patient").doesNotExist())
                .andExpect(jsonPath("$.warnings.length()").value(1))
                .andExpect(jsonPath("$.partial").value(true));
    }

    @Test
    void analyzeReturns503AndRecordsFailedAnalysisWhenAiServiceFails() throws Exception {
        when(examClient.getExamById(30L)).thenReturn(
                new ExamSummaryDto(30L, 3L, Instant.now(), "CHEST_XRAY", "Test", "READY_FOR_ANALYSIS", 77L));
        when(examClient.getImageBytes(77L)).thenReturn(new byte[]{8, 9});
        when(aiInferenceClient.predict(any(AiPredictRequest.class)))
                .thenThrow(new IllegalStateException("FastAPI timeout"));

        mockMvc.perform(post("/api/exams/30/analyze"))
                .andExpect(status().isServiceUnavailable());

        var stored = resultRepository.findAll();
        assertThat(stored).hasSize(1);
        assertThat(stored.get(0).getStatus()).isEqualTo("FAILED");
    }

    @Test
    void validationPublicationWorkflowPdfExportAndPatientIsolation() throws Exception {
        when(examClient.getExamById(40L)).thenReturn(
                new ExamSummaryDto(40L, 5L, Instant.now(), "CHEST_XRAY", "Fièvre", "READY_FOR_ANALYSIS", 88L));
        when(examClient.getImageBytes(88L)).thenReturn(new byte[]{1, 2, 3, 4});
        when(aiInferenceClient.predict(any(AiPredictRequest.class))).thenReturn(
                new AiPredictResponse("PNEUMONIA", 0.912, "resnet18", "v2.0", "COMPLETED", "base64img", "bas droite"));
        when(patientClient.getPatientById(5L)).thenReturn(
                new PatientSummaryDto(5L, "P-55556666", "Omar", "Berrada", 1982, "M", "omar@medvision.local", false));

        MvcResult created = mockMvc.perform(post("/api/exams/40/analyze"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.validationStatus").value("DRAFT"))
                .andReturn();

        long resultId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        // Patient cannot view DRAFT result
        mockMvc.perform(get("/api/results/{id}/details", resultId)
                        .header("X-Auth-Role", "PATIENT")
                        .header("X-Auth-Patient-Id", "5"))
                .andExpect(status().isForbidden());

        // Doctor validates and publishes report
        mockMvc.perform(patch("/api/results/{id}/validate", resultId)
                        .header("X-Auth-Username", "dr.sara")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "status": "PUBLISHED",
                                  "doctorComment": "Foyer basal droit confirmé, antibiothérapie prescrite."
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.validationStatus").value("PUBLISHED"))
                .andExpect(jsonPath("$.validatedBy").value("dr.sara"))
                .andExpect(jsonPath("$.publishedAt").isNotEmpty());

        // Patient owns result #5 and sees it once PUBLISHED
        mockMvc.perform(get("/api/patients/5/results")
                        .header("X-Auth-Role", "PATIENT")
                        .header("X-Auth-Patient-Id", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].modelEvaluations.length()").value(0));

        // Wrong patient gets 403 Forbidden (IDOR check)
        mockMvc.perform(get("/api/results/{id}/details", resultId)
                        .header("X-Auth-Role", "PATIENT")
                        .header("X-Auth-Patient-Id", "999"))
                .andExpect(status().isForbidden());

        // PDF report downloads cleanly
        MvcResult pdfRes = mockMvc.perform(get("/api/results/{id}/pdf", resultId)
                        .header("X-Auth-Role", "PATIENT")
                        .header("X-Auth-Patient-Id", "5"))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn();

        byte[] pdfBytes = pdfRes.getResponse().getContentAsByteArray();
        assertThat(pdfBytes.length).isGreaterThan(500);
        assertThat(new String(pdfBytes, 0, 4)).isEqualTo("%PDF");
    }
}
