package com.medvision.analysis.client;

import com.medvision.analysis.dto.AiExplainRequest;
import com.medvision.analysis.dto.AiExplainResponse;
import com.medvision.analysis.dto.AiPredictRequest;
import com.medvision.analysis.dto.AiPredictResponse;
import com.medvision.analysis.dto.AiReferenceDto;
import com.medvision.analysis.dto.AiVerifyRequest;
import com.medvision.analysis.dto.AiVerifyResponse;
import com.medvision.analysis.dto.ExamSummaryDto;
import com.medvision.analysis.dto.PatientSummaryDto;
import com.medvision.analysis.exception.ResourceNotFoundException;
import com.medvision.analysis.exception.UpstreamUnavailableException;
import feign.FeignException;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class ResilientClientsService {

    private static final Logger log = LoggerFactory.getLogger(ResilientClientsService.class);

    private final ExamClient examClient;
    private final PatientClient patientClient;
    private final AiInferenceClient aiInferenceClient;

    public ResilientClientsService(ExamClient examClient,
                                   PatientClient patientClient,
                                   AiInferenceClient aiInferenceClient) {
        this.examClient = examClient;
        this.patientClient = patientClient;
        this.aiInferenceClient = aiInferenceClient;
    }

    @CircuitBreaker(name = "examService", fallbackMethod = "onExamRequiredFallback")
    @Retry(name = "examService")
    public ExamSummaryDto getExamOrThrow(Long examId) {
        return examClient.getExamById(examId);
    }

    @CircuitBreaker(name = "examService", fallbackMethod = "onImageRequiredFallback")
    @Retry(name = "examService")
    public byte[] getImageBytesOrThrow(Long imageId) {
        return examClient.getImageBytes(imageId);
    }

    @CircuitBreaker(name = "aiService", fallbackMethod = "onAiRequiredFallback")
    @Retry(name = "aiService")
    public AiPredictResponse predictOrThrow(String imageBase64) {
        return aiInferenceClient.predict(new AiPredictRequest(imageBase64));
    }

    public Optional<AiExplainResponse> tryExplain(String prediction,
                                                  double confidence,
                                                  String heatmapRegion,
                                                  String noiseLevel) {
        try {
            AiExplainRequest request = new AiExplainRequest(
                    prediction,
                    confidence,
                    heatmapRegion != null ? heatmapRegion : "",
                    (noiseLevel != null && !noiseLevel.isBlank()) ? noiseLevel : "none"
            );
            return Optional.ofNullable(aiInferenceClient.explain(request));
        } catch (Exception ex) {
            log.warn("Impossible de générer l'explication RAG/LLM pour {} : {}", prediction, ex.getMessage());
            return Optional.empty();
        }
    }

    public Optional<AiVerifyResponse> tryVerify(String explanation,
                                                List<AiReferenceDto> references,
                                                String prediction,
                                                double confidence) {
        if (explanation == null || explanation.isBlank()) {
            return Optional.empty();
        }
        try {
            AiVerifyRequest request = new AiVerifyRequest(
                    explanation,
                    references != null ? references : List.of(),
                    prediction,
                    confidence
            );
            return Optional.ofNullable(aiInferenceClient.verify(request));
        } catch (Exception ex) {
            log.warn("Impossible de vérifier l'explication NLI : {}", ex.getMessage());
            return Optional.empty();
        }
    }

    @CircuitBreaker(name = "examService", fallbackMethod = "onTryExamFallback")
    public Optional<ExamSummaryDto> tryGetExam(Long examId) {
        return Optional.ofNullable(examClient.getExamById(examId));
    }

    @CircuitBreaker(name = "patientService", fallbackMethod = "onTryPatientFallback")
    public Optional<PatientSummaryDto> tryGetPatient(Long patientId) {
        return Optional.ofNullable(patientClient.getPatientById(patientId));
    }

    @CircuitBreaker(name = "patientService", fallbackMethod = "onTryPatientCountFallback")
    public Long tryGetPatientTotalCount() {
        Map<String, Long> stats = patientClient.getPatientCount();
        return stats == null ? null : stats.get("total");
    }

    @CircuitBreaker(name = "examService", fallbackMethod = "onTryExamCountFallback")
    public Long tryGetExamTotalCount() {
        Map<String, Long> stats = examClient.getExamCount();
        return stats == null ? null : stats.get("total");
    }

    public void tryMarkExamAnalyzed(Long examId) {
        try {
            examClient.updateStatus(examId, "ANALYZED");
        } catch (Exception ex) {
            log.warn("Impossible de mettre à jour le statut de l'examen {} : {}", examId, ex.getMessage());
        }
    }

    @SuppressWarnings("unused")
    private ExamSummaryDto onExamRequiredFallback(Long examId, FeignException.NotFound notFound) {
        throw new ResourceNotFoundException("Examen introuvable : " + examId);
    }

    @SuppressWarnings("unused")
    private ExamSummaryDto onExamRequiredFallback(Long examId, Throwable ex) {
        throw new UpstreamUnavailableException("exam-service", ex);
    }

    @SuppressWarnings("unused")
    private byte[] onImageRequiredFallback(Long imageId, FeignException.NotFound notFound) {
        throw new ResourceNotFoundException("Image introuvable : " + imageId);
    }

    @SuppressWarnings("unused")
    private byte[] onImageRequiredFallback(Long imageId, Throwable ex) {
        throw new UpstreamUnavailableException("exam-service", ex);
    }

    @SuppressWarnings("unused")
    private AiPredictResponse onAiRequiredFallback(String imageBase64, Throwable ex) {
        throw new UpstreamUnavailableException("ai-service", ex);
    }

    @SuppressWarnings("unused")
    private Optional<ExamSummaryDto> onTryExamFallback(Long examId, Throwable ex) {
        log.warn("Fallback exam-service pour l'examen {} : {}", examId, ex.getMessage());
        return Optional.empty();
    }

    @SuppressWarnings("unused")
    private Optional<PatientSummaryDto> onTryPatientFallback(Long patientId, Throwable ex) {
        log.warn("Fallback patient-service pour le patient {} : {}", patientId, ex.getMessage());
        return Optional.empty();
    }

    @SuppressWarnings("unused")
    private Long onTryPatientCountFallback(Throwable ex) {
        log.warn("Fallback patient-service pour le comptage patients : {}", ex.getMessage());
        return null;
    }

    @SuppressWarnings("unused")
    private Long onTryExamCountFallback(Throwable ex) {
        log.warn("Fallback exam-service pour le comptage examens : {}", ex.getMessage());
        return null;
    }
}
