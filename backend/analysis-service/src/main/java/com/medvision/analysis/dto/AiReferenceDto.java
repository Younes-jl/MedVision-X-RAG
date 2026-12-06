package com.medvision.analysis.dto;

public record AiReferenceDto(
        String id,
        String title,
        String source,
        String category,
        String text,
        Integer rank,
        Double score
) {
}
