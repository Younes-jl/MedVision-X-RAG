package com.medvision.analysis.dto;

public record AiPredictResponse(
        String prediction,
        double confidence,
        String model,
        String modelVersion,
        String status,
        String heatmapBase64,
        String heatmapRegion
) {
}
