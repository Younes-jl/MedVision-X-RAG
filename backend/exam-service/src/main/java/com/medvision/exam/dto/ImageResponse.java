package com.medvision.exam.dto;

import java.time.Instant;

public record ImageResponse(
        Long id,
        Long examId,
        String originalFilename,
        String contentType,
        long fileSize,
        int width,
        int height,
        String contentUrl,
        Instant uploadedAt
) {
}
