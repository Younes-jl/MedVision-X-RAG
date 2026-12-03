package com.medvision.analysis.dto;

public record ModelEvaluationResponse(
        String modelName,
        String prediction,
        Double confidence,
        String status,
        String message
) {
}
