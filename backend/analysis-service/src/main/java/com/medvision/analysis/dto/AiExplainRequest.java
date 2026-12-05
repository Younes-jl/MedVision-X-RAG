package com.medvision.analysis.dto;

public record AiExplainRequest(
        String prediction,
        double confidence,
        String heatmap_region,
        String noise_level
) {
}
