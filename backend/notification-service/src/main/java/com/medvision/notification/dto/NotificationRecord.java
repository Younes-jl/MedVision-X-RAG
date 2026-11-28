package com.medvision.notification.dto;

import java.time.Instant;

public record NotificationRecord(
        Long resultId,
        Long examId,
        String recipient,
        String subject,
        String prediction,
        String status,
        Instant processedAt
) {
}
