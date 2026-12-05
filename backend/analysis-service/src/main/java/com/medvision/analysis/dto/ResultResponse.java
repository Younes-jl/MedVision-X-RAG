package com.medvision.analysis.dto;

import java.time.Instant;
import java.util.List;

public record ResultResponse(
        Long id,
        Long examId,
        Long patientId,
        String modelName,
        String modelVersion,
        String prediction,
        double confidence,
        String status,
        String heatmapBase64,
        String heatmapRegion,
        String explanation,
        String verificationStatus,
        String validationStatus,
        String doctorComment,
        String validatedBy,
        Instant validatedAt,
        Instant publishedAt,
        long processingTimeMs,
        Instant createdAt,
        List<ModelEvaluationResponse> modelEvaluations,
        String noiseLevel,
        String explanationMode,
        List<String> citations,
        List<AiReferenceDto> references,
        String disclaimer
) {
    public ResultResponse(Long id,
                          Long examId,
                          Long patientId,
                          String modelName,
                          String modelVersion,
                          String prediction,
                          double confidence,
                          String status,
                          String heatmapBase64,
                          String heatmapRegion,
                          String explanation,
                          String verificationStatus,
                          long processingTimeMs,
                          Instant createdAt) {
        this(id, examId, patientId, modelName, modelVersion, prediction, confidence, status,
                heatmapBase64, heatmapRegion, explanation, verificationStatus,
                "DRAFT", null, null, null, null, processingTimeMs, createdAt, List.of(),
                null, null, List.of(), List.of(), null);
    }

    public ResultResponse(Long id,
                          Long examId,
                          Long patientId,
                          String modelName,
                          String modelVersion,
                          String prediction,
                          double confidence,
                          String status,
                          String heatmapBase64,
                          String heatmapRegion,
                          String explanation,
                          String verificationStatus,
                          String validationStatus,
                          String doctorComment,
                          String validatedBy,
                          Instant validatedAt,
                          Instant publishedAt,
                          long processingTimeMs,
                          Instant createdAt,
                          List<ModelEvaluationResponse> modelEvaluations) {
        this(id, examId, patientId, modelName, modelVersion, prediction, confidence, status,
                heatmapBase64, heatmapRegion, explanation, verificationStatus,
                validationStatus, doctorComment, validatedBy, validatedAt, publishedAt,
                processingTimeMs, createdAt, modelEvaluations,
                null, null, List.of(), List.of(), null);
    }

    public ResultResponse withoutModelEvaluations() {
        return new ResultResponse(
                id,
                examId,
                patientId,
                modelName,
                modelVersion,
                prediction,
                confidence,
                status,
                heatmapBase64,
                heatmapRegion,
                explanation,
                verificationStatus,
                validationStatus,
                doctorComment,
                validatedBy,
                validatedAt,
                publishedAt,
                processingTimeMs,
                createdAt,
                List.of(),
                noiseLevel,
                explanationMode,
                citations,
                references,
                disclaimer
        );
    }
}
