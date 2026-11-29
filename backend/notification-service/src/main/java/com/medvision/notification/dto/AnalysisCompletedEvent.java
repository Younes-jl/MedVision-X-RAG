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
        String eventType,
        String doctorComment,
        Instant timestamp
) {
    public AnalysisCompletedEvent(Long resultId,
                                  Long examId,
                                  Long patientId,
                                  String patientCode,
                                  String patientName,
                                  String prediction,
                                  double confidence,
                                  String modelName,
                                  String heatmapRegion,
                                  String recipientEmail,
                                  Instant timestamp) {
        this(resultId, examId, patientId, patientCode, patientName, prediction, confidence,
                modelName, heatmapRegion, recipientEmail, "AI_COMPLETED", null, timestamp);
    }
}
