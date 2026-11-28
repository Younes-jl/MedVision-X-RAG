package com.medvision.notification.dto;

import java.time.Instant;

public record AnalysisCompletedEvent(
        Long resultId,
        Long examId,
        Long patientId,
        String patientCode,
        String patientName,
        String prediction,
        double confidence,
        String modelName,
        String heatmapRegion,
        String recipientEmail,
        Instant timestamp
) {
}
