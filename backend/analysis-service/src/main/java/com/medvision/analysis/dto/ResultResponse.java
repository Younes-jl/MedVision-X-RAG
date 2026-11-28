package com.medvision.analysis.dto;

import java.time.Instant;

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
        long processingTimeMs,
        Instant createdAt
) {
}
