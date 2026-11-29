package com.medvision.auth.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class AuthControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void seededAdminLoginAndUserManagementFlow() throws Exception {
        String loginBody = """
                {
                  "username": "admin",
                  "password": "admin123"
                }
                """;

        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.username").value("admin"))
                .andExpect(jsonPath("$.user.role").value("ADMIN"))
                .andReturn();

        JsonNode loginJson = objectMapper.readTree(loginResult.getResponse().getContentAsString());
        String adminToken = loginJson.get("token").asText();
        assertThat(adminToken).isNotBlank();

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("admin"));

        String createDoctorBody = """
                {
                  "username": "dr.sara",
                  "password": "doctorPassword1",
                  "fullName": "Dr. Sara Tazi",
                  "email": "sara.tazi@medvision.local",
                  "role": "DOCTOR"
                }
                """;

        mockMvc.perform(post("/api/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createDoctorBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("dr.sara"))
                .andExpect(jsonPath("$.role").value("DOCTOR"));

        MvcResult doctorLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "dr.sara",
                                  "password": "doctorPassword1"
                                }
                                """))
                .andExpect(status().isOk())
                .andReturn();

        String doctorToken = objectMapper.readTree(doctorLogin.getResponse().getContentAsString())
                .get("token").asText();

        mockMvc.perform(get("/api/users")
                        .header("Authorization", "Bearer " + doctorToken))
                .andExpect(status().isForbidden());

        MvcResult usersList = mockMvc.perform(get("/api/users")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        long doctorId = objectMapper.readTree(usersList.getResponse().getContentAsString()).get(0).get("id").asLong();

        mockMvc.perform(patch("/api/users/{id}/enabled", doctorId)
                        .param("enabled", "false")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        mockMvc.perform(patch("/api/users/{id}/active", doctorId)
                        .param("active", "true")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true));

        // Doctor creates a linked PATIENT account via POST /api/users/patients
        String createPatientBody = """
                {
                  "username": "patient.amina",
                  "password": "patientPassword1",
                  "fullName": "Amina Benali",
                  "email": "amina.benali@medvision.local",
                  "patientId": 77
                }
                """;

        mockMvc.perform(post("/api/users/patients")
                        .header("Authorization", "Bearer " + doctorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createPatientBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("patient.amina"))
                .andExpect(jsonPath("$.role").value("PATIENT"))
                .andExpect(jsonPath("$.patientId").value(77));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "patient.amina",
                                  "password": "patientPassword1"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.role").value("PATIENT"))
                .andExpect(jsonPath("$.user.patientId").value(77));
    }

    @Test
    void protectedEndpointsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isUnauthorized());
    }
}
