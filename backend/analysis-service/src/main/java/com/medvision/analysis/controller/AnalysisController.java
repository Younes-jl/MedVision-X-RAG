package com.medvision.analysis.controller;

import com.medvision.analysis.dto.DashboardSummaryResponse;
import com.medvision.analysis.dto.ResultDetailsResponse;
import com.medvision.analysis.dto.ResultResponse;
import com.medvision.analysis.dto.ValidationRequest;
import com.medvision.analysis.entity.AIModel;
import com.medvision.analysis.service.AnalysisService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class AnalysisController {

    private final AnalysisService analysisService;

    public AnalysisController(AnalysisService analysisService) {
        this.analysisService = analysisService;
    }

    @PostMapping("/api/exams/{examId}/analyze")
    public ResponseEntity<ResultResponse> analyze(
            @PathVariable Long examId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        AnalysisService.AnalysisRunOutcome outcome = analysisService.analyze(examId, idempotencyKey);
        HttpStatus status = outcome.replayed() ? HttpStatus.OK : HttpStatus.CREATED;
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(status);
        if (outcome.replayed()) {
            builder.header("Idempotent-Replay", "true");
        }
        return builder.body(outcome.result());
    }

    @GetMapping("/api/exams/{examId}/results")
    public ResponseEntity<List<ResultResponse>> findByExam(@PathVariable Long examId) {
        return ResponseEntity.ok(analysisService.findByExamId(examId));
    }

    @GetMapping("/api/results")
    public ResponseEntity<List<ResultResponse>> findAll() {
        return ResponseEntity.ok(analysisService.findAll());
    }

    @GetMapping("/api/results/{id}")
    public ResponseEntity<ResultResponse> findById(@PathVariable Long id) {
        return ResponseEntity.ok(analysisService.findById(id));
    }

    @PostMapping("/api/results/{id}/explain")
    public ResponseEntity<ResultResponse> retryExplanation(@PathVariable Long id) {
        return ResponseEntity.ok(analysisService.retryExplanation(id));
    }

    @GetMapping("/api/results/{id}/details")
    public ResponseEntity<ResultDetailsResponse> findDetails(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Role", required = false) String authRole,
            @RequestHeader(value = "X-Auth-Patient-Id", required = false) String authPatientId) {
        return ResponseEntity.ok(analysisService.getResultDetails(id, authRole, authPatientId));
    }

    @PatchMapping("/api/results/{id}/validate")
    public ResponseEntity<ResultResponse> validate(
            @PathVariable Long id,
            @Valid @RequestBody ValidationRequest request,
            @RequestHeader(value = "X-Auth-Username", required = false) String username) {
        return ResponseEntity.ok(analysisService.validateResult(id, request, username));
    }

    @GetMapping(value = "/api/results/{id}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> downloadPdf(
            @PathVariable Long id,
            @RequestHeader(value = "X-Auth-Role", required = false) String authRole,
            @RequestHeader(value = "X-Auth-Patient-Id", required = false) String authPatientId) {
        byte[] pdfBytes = analysisService.generatePdfReport(id, authRole, authPatientId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"medvision-rapport-" + id + ".pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdfBytes);
    }

    @GetMapping("/api/patients/{patientId}/results")
    public ResponseEntity<List<ResultResponse>> findByPatient(
            @PathVariable Long patientId,
            @RequestHeader(value = "X-Auth-Role", required = false) String authRole,
            @RequestHeader(value = "X-Auth-Patient-Id", required = false) String authPatientId) {
        return ResponseEntity.ok(analysisService.findByPatientId(patientId, authRole, authPatientId));
    }

    @GetMapping({"/api/dashboard/summary", "/api/dashboard"})
    public ResponseEntity<DashboardSummaryResponse> dashboardSummary() {
        return ResponseEntity.ok(analysisService.getDashboardSummary());
    }

    @GetMapping("/api/results/models")
    public ResponseEntity<List<AIModel>> listModels() {
        return ResponseEntity.ok(analysisService.listModels());
    }
}
