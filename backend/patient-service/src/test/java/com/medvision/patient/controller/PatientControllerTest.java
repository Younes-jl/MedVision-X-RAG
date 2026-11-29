package com.medvision.patient.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medvision.patient.repository.PatientRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class PatientControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PatientRepository repository;

    @BeforeEach
    void cleanDb() {
        repository.deleteAll();
    }

    @Test
    void createSearchUpdateAndArchiveFlow() throws Exception {
        String createBody = """
                {
                  "firstName": "Karim",
                  "lastName": "El Fassi",
                  "birthYear": 1978,
                  "gender": "M"
                }
                """;

        MvcResult created = mockMvc.perform(post("/api/patients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.patientCode").isNotEmpty())
                .andExpect(jsonPath("$.firstName").value("Karim"))
                .andExpect(jsonPath("$.archived").value(false))
                .andReturn();

        JsonNode createdJson = objectMapper.readTree(created.getResponse().getContentAsString());
        long id = createdJson.get("id").asLong();
        String code = createdJson.get("patientCode").asText();
        assertThat(code).startsWith("P-");

        mockMvc.perform(get("/api/patients").param("q", "karim"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id));

        String updateBody = """
                {
                  "firstName": "Karim",
                  "lastName": "El Fassi Updated",
                  "birthYear": 1978,
                  "gender": "M"
                }
                """;

        mockMvc.perform(put("/api/patients/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(updateBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.lastName").value("El Fassi Updated"));

        mockMvc.perform(patch("/api/patients/{id}/archive", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.archived").value(true));

        mockMvc.perform(get("/api/patients"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mockMvc.perform(get("/api/patients").param("includeArchived", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void createWithInvalidPayloadReturns400() throws Exception {
        String invalidBody = """
                {
                  "firstName": "",
                  "lastName": "Test",
                  "birthYear": 1800,
                  "gender": "UNKNOWN"
                }
                """;

        mockMvc.perform(post("/api/patients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidBody))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.validationErrors.firstName").exists())
                .andExpect(jsonPath("$.validationErrors.birthYear").exists())
                .andExpect(jsonPath("$.validationErrors.gender").exists());
    }

    @Test
    void findUnknownPatientReturns404() throws Exception {
        mockMvc.perform(get("/api/patients/99999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    void instanceEndpointReportsServiceAndPort() throws Exception {
        mockMvc.perform(get("/api/patients/instance"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.service").value("patient-service"))
                .andExpect(jsonPath("$.port").isNotEmpty());
    }

    @Test
    void medicalRecordAndClinicalNotesFlow() throws Exception {
        MvcResult created = mockMvc.perform(post("/api/patients")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "firstName": "Yasmine",
                                  "lastName": "Alaoui",
                                  "birthYear": 1994,
                                  "gender": "F",
                                  "email": "yasmine.alaoui@medvision.local"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("yasmine.alaoui@medvision.local"))
                .andReturn();

        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(get("/api/patients/{id}/medical-record", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.patientId").value(id))
                .andExpect(jsonPath("$.notes.length()").value(0));

        mockMvc.perform(put("/api/patients/{id}/medical-record", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "bloodGroup": "A+",
                                  "allergies": "Pénicilline",
                                  "chronicConditions": "Asthme léger",
                                  "emergencyContact": "+212600112233"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bloodGroup").value("A+"))
                .andExpect(jsonPath("$.allergies").value("Pénicilline"));

        mockMvc.perform(post("/api/patients/{id}/notes", id)
                        .header("X-Auth-Username", "dr.karim")
                        .header("X-Auth-Role", "DOCTOR")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": "Consultation pneumologie",
                                  "content": "Auscultation claire après traitement."
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.authorName").value("dr.karim"))
                .andExpect(jsonPath("$.authorRole").value("DOCTOR"));

        mockMvc.perform(get("/api/patients/{id}/medical-record", id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.notes.length()").value(1))
                .andExpect(jsonPath("$.notes[0].title").value("Consultation pneumologie"));
    }
}
