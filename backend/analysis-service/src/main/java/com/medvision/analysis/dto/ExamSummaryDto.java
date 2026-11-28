package com.medvision.analysis.dto;

import java.time.Instant;

public record ExamSummaryDto(
        Long id,
        Long patientId,
        Instant examDate,
        String modality,
        String clinicalNotes,
        String status,
        Long latestImageId
) {
}
