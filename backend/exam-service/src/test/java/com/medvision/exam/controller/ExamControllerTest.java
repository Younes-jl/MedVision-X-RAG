package com.medvision.exam.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medvision.exam.client.PatientClient;
import com.medvision.exam.dto.PatientSummaryDto;
import com.medvision.exam.repository.MedicalExamRepository;
import feign.FeignException;
import feign.Request;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class ExamControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private MedicalExamRepository examRepository;

    @MockitoBean
    private PatientClient patientClient;

    @BeforeEach
    void cleanDb() {
        examRepository.deleteAll();
    }

    @Test
    void createExamAndUploadValidatedImageFlow() throws Exception {
        when(patientClient.getPatientById(1L))
                .thenReturn(new PatientSummaryDto(1L, "P-AAA11111", "Amine", "Benali", 1985, "M", false));

        String examJson = """
                {
                  "patientId": 1,
                  "modality": "CHEST_XRAY",
                  "clinicalNotes": "Toux et fièvre depuis 4 jours"
                }
                """;

        MvcResult created = mockMvc.perform(post("/api/exams")
                        .header("X-Auth-Username", "dr.sara")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(examJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("PENDING_IMAGE"))
                .andExpect(jsonPath("$.createdBy").value("dr.sara"))
                .andReturn();

        long examId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        BufferedImage img = new BufferedImage(32, 32, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream pngOut = new ByteArrayOutputStream();
        ImageIO.write(img, "png", pngOut);
        MockMultipartFile multipartFile = new MockMultipartFile(
                "file", "radio.png", "image/png", pngOut.toByteArray()
        );

        MvcResult uploaded = mockMvc.perform(multipart("/api/exams/{id}/images", examId).file(multipartFile))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.width").value(32))
                .andExpect(jsonPath("$.height").value(32))
                .andReturn();

        JsonNode imgNode = objectMapper.readTree(uploaded.getResponse().getContentAsString());
        long imageId = imgNode.get("id").asLong();

        mockMvc.perform(get("/api/exams/{id}", examId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("READY_FOR_ANALYSIS"))
                .andExpect(jsonPath("$.latestImageId").value(imageId));

        byte[] fetchedBytes = mockMvc.perform(get("/api/exams/images/{imageId}/content", imageId))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andReturn()
                .getResponse()
                .getContentAsByteArray();

        assertThat(fetchedBytes).isEqualTo(pngOut.toByteArray());

        byte[] fetchedByExamAlias = mockMvc.perform(get("/api/exams/{id}/image", examId))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andReturn()
                .getResponse()
                .getContentAsByteArray();

        assertThat(fetchedByExamAlias).isEqualTo(pngOut.toByteArray());

        mockMvc.perform(get("/api/exams/count"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void createExamReturns404WhenPatientDoesNotExist() throws Exception {
        Request dummyRequest = Request.create(Request.HttpMethod.GET, "/api/patients/99",
                Map.of(), null, StandardCharsets.UTF_8, null);
        when(patientClient.getPatientById(99L))
                .thenThrow(new FeignException.NotFound("Not Found", dummyRequest, null, null));

        mockMvc.perform(post("/api/exams")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "patientId": 99,
                                  "clinicalNotes": "Test"
                                }
                                """))
                .andExpect(status().isNotFound());
    }

    @Test
    void createExamReturns503WhenPatientServiceUnavailable() throws Exception {
        when(patientClient.getPatientById(5L))
                .thenThrow(new IllegalStateException("Connection refused"));

        mockMvc.perform(post("/api/exams")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "patientId": 5
                                }
                                """))
                .andExpect(status().isServiceUnavailable());
    }

    @Test
    void createExamReturns409WhenPatientIsArchived() throws Exception {
        when(patientClient.getPatientById(7L))
                .thenReturn(new PatientSummaryDto(7L, "P-ARCH0001", "Salma", "Idrissi", 1990, "F", true));

        mockMvc.perform(post("/api/exams")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "patientId": 7
                                }
                                """))
                .andExpect(status().isConflict());
    }
}
