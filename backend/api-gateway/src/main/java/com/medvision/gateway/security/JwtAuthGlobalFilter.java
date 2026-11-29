package com.medvision.gateway.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.List;
import java.util.Set;

@Component
public class JwtAuthGlobalFilter implements GlobalFilter, Ordered {

    private static final String BEARER_PREFIX = "Bearer ";
    private static final List<String> PUBLIC_PATHS = List.of(
            "/api/auth/login",
            "/actuator/health",
            "/actuator/info"
    );
    private static final Set<String> CLINICAL_ACCOUNT_CREATORS = Set.of("ADMIN", "DOCTOR", "RADIOLOGIST");

    private final SecretKey signingKey;

    public JwtAuthGlobalFilter(@Value("${jwt.secret}") String secret) {
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public int getOrder() {
        return -1;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        if (request.getMethod() == HttpMethod.OPTIONS) {
            return chain.filter(exchange);
        }

        String path = request.getURI().getPath();
        if (isPublicPath(path)) {
            return chain.filter(exchange);
        }

        String header = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith(BEARER_PREFIX)) {
            return reject(exchange, HttpStatus.UNAUTHORIZED, "En-tête Authorization Bearer manquant");
        }

        String token = header.substring(BEARER_PREFIX.length()).trim();
        Claims claims;
        try {
            claims = Jwts.parser()
                    .verifyWith(signingKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            if (claims.getSubject() == null || claims.getExpiration() == null || claims.getExpiration().before(new Date())) {
                return reject(exchange, HttpStatus.UNAUTHORIZED, "Token JWT expiré ou invalide");
            }
        } catch (JwtException | IllegalArgumentException ex) {
            return reject(exchange, HttpStatus.UNAUTHORIZED, "Token JWT invalide");
        }

        String role = String.valueOf(claims.get("role")).toUpperCase();
        String patientIdClaim = claims.get("patientId") != null ? String.valueOf(claims.get("patientId")) : null;

        if (path.startsWith("/api/users/patients")) {
            if (!CLINICAL_ACCOUNT_CREATORS.contains(role)) {
                return reject(exchange, HttpStatus.FORBIDDEN, "Accès réservé aux médecins et administrateurs");
            }
        } else if ((path.startsWith("/api/users") || path.startsWith("/api/ai")) && !"ADMIN".equals(role)) {
            return reject(exchange, HttpStatus.FORBIDDEN, "Accès réservé aux administrateurs");
        }

        if ("PATIENT".equals(role) && !isAllowedForPatient(request.getMethod(), path, patientIdClaim)) {
            return reject(exchange, HttpStatus.FORBIDDEN, "Accès refusé pour l'espace patient");
        }

        ServerHttpRequest.Builder mutatedBuilder = request.mutate()
                .header("X-Auth-Username", claims.getSubject())
                .header("X-Auth-Role", role);
        if (patientIdClaim != null) {
            mutatedBuilder.header("X-Auth-Patient-Id", patientIdClaim);
        }

        return chain.filter(exchange.mutate().request(mutatedBuilder.build()).build());
    }

    private boolean isAllowedForPatient(HttpMethod method, String path, String patientId) {
        if (method != HttpMethod.GET) {
            return false;
        }
        if (path.startsWith("/api/auth/")) {
            return true;
        }
        if (patientId != null && !patientId.isBlank()) {
            String patientPrefix = "/api/patients/" + patientId;
            if (path.equals(patientPrefix)
                    || path.equals(patientPrefix + "/medical-record")
                    || path.equals(patientPrefix + "/results")) {
                return true;
            }
        }
        if (path.matches("^/api/results/\\d+/(details|pdf)$")) {
            return true;
        }
        return path.matches("^/api/exams/\\d+$") || path.startsWith("/api/exams/images/");
    }

    private boolean isPublicPath(String path) {
        return PUBLIC_PATHS.stream().anyMatch(path::equals);
    }

    private Mono<Void> reject(ServerWebExchange exchange, HttpStatus status, String message) {
        exchange.getResponse().setStatusCode(status);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String payload = String.format("{\"status\":%d,\"error\":\"%s\",\"message\":\"%s\"}",
                status.value(), status.getReasonPhrase(), message);
        DataBuffer buffer = exchange.getResponse().bufferFactory().wrap(payload.getBytes(StandardCharsets.UTF_8));
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }
}
