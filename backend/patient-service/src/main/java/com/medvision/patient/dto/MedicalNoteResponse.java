package com.medvision.patient.dto;

import java.time.Instant;

public record MedicalNoteResponse(
        Long id,
        Long patientId,
        String title,
        String content,
        String authorName,
        String authorRole,
        Instant createdAt
) {
}
