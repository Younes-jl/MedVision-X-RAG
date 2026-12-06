package com.medvision.analysis.dto;

import java.util.List;

public record AiPredictResponse(
        String prediction,
        double confidence,
        String model,
        String modelVersion,
        String status,
        String heatmapBase64,
        String heatmapRegion,
        String noiseLevel,
        List<ModelEvaluationResponse> modelEvaluations
) {
    public AiPredictResponse(String prediction,
                             double confidence,
                             String model,
                             String modelVersion,
                             String status,
                             String heatmapBase64,
                             String heatmapRegion) {
        this(prediction, confidence, model, modelVersion, status, heatmapBase64, heatmapRegion, null, List.of());
    }

    public AiPredictResponse(String prediction,
                             double confidence,
                             String model,
                             String modelVersion,
                             String status,
                             String heatmapBase64,
                             String heatmapRegion,
                             List<ModelEvaluationResponse> modelEvaluations) {
        this(prediction, confidence, model, modelVersion, status, heatmapBase64, heatmapRegion, null, modelEvaluations);
    }
}
