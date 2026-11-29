package com.medvision.gateway;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.reactive.AutoConfigureWebTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureWebTestClient
class ApiGatewayApplicationTests {

    @Autowired
    private WebTestClient webTestClient;

    @Value("${jwt.secret}")
    private String jwtSecret;

    @Test
    void actuatorHealthRespondsUpWithoutAuth() {
        webTestClient.get()
                .uri("/actuator/health")
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.status").isEqualTo("UP");
    }

    @Test
    void protectedRouteWithoutTokenReturns401() {
        webTestClient.get()
                .uri("/api/patients")
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody()
                .jsonPath("$.status").isEqualTo(401);
    }

    @Test
    void usersRouteWithNonAdminRoleReturns403() {
        String doctorJwt = Jwts.builder()
                .subject("dr.karim")
                .claim("role", "DOCTOR")
                .issuedAt(new Date())
                .expiration(Date.from(Instant.now().plus(1, ChronoUnit.HOURS)))
                .signWith(Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
                .compact();

        webTestClient.get()
                .uri("/api/users")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + doctorJwt)
                .exchange()
                .expectStatus().isForbidden()
                .expectBody()
                .jsonPath("$.status").isEqualTo(403);

        webTestClient.get()
                .uri("/api/ai/metrics")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + doctorJwt)
                .exchange()
                .expectStatus().isForbidden()
                .expectBody()
                .jsonPath("$.status").isEqualTo(403);
    }

    @Test
    void protectedRouteWithInvalidTokenReturns401() {
        webTestClient.get()
                .uri("/api/patients")
                .header(HttpHeaders.AUTHORIZATION, "Bearer invalid.jwt.token")
                .exchange()
                .expectStatus().isUnauthorized()
                .expectBody()
                .jsonPath("$.status").isEqualTo(401);
    }

    @Test
    void patientRoleCannotListAllPatientsOrMutateAndTechnicianCannotCreatePatientAccount() {
        String patientJwt = Jwts.builder()
                .subject("patient.amina")
                .claim("role", "PATIENT")
                .claim("patientId", 12L)
                .issuedAt(new Date())
                .expiration(Date.from(Instant.now().plus(1, ChronoUnit.HOURS)))
                .signWith(Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
                .compact();

        webTestClient.get()
                .uri("/api/patients")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + patientJwt)
                .exchange()
                .expectStatus().isForbidden()
                .expectBody()
                .jsonPath("$.status").isEqualTo(403);

        webTestClient.post()
                .uri("/api/patients")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + patientJwt)
                .exchange()
                .expectStatus().isForbidden();

        String techJwt = Jwts.builder()
                .subject("tech.omar")
                .claim("role", "TECHNICIAN")
                .issuedAt(new Date())
                .expiration(Date.from(Instant.now().plus(1, ChronoUnit.HOURS)))
                .signWith(Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
                .compact();

        webTestClient.post()
                .uri("/api/users/patients")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + techJwt)
                .exchange()
                .expectStatus().isForbidden();
    }
}
