package com.medvision.exam.dto;

import com.medvision.exam.entity.ExamStatus;

import java.time.Instant;
import java.util.List;

public record ExamResponse(
        Long id,
        Long patientId,
        Instant examDate,
        String modality,
        String clinicalNotes,
        ExamStatus status,
        String createdBy,
        Long latestImageId,
        List<ImageResponse> images,
        Instant createdAt,
        Instant updatedAt
) {
}
