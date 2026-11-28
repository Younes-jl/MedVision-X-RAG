package com.medvision.analysis.controller;

import com.medvision.analysis.dto.DashboardSummaryResponse;
import com.medvision.analysis.dto.ResultDetailsResponse;
import com.medvision.analysis.dto.ResultResponse;
import com.medvision.analysis.entity.AIModel;
import com.medvision.analysis.service.AnalysisService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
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

    @GetMapping("/api/results")
    public ResponseEntity<List<ResultResponse>> findAll() {
        return ResponseEntity.ok(analysisService.findAll());
    }

    @GetMapping("/api/results/{id}")
    public ResponseEntity<ResultResponse> findById(@PathVariable Long id) {
        return ResponseEntity.ok(analysisService.findById(id));
    }

    @GetMapping("/api/results/{id}/details")
    public ResponseEntity<ResultDetailsResponse> findDetails(@PathVariable Long id) {
        return ResponseEntity.ok(analysisService.getResultDetails(id));
    }

    @GetMapping("/api/patients/{patientId}/results")
    public ResponseEntity<List<ResultResponse>> findByPatient(@PathVariable Long patientId) {
        return ResponseEntity.ok(analysisService.findByPatientId(patientId));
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
