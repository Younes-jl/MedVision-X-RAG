package com.medvision.analysis.dto;

import java.util.List;

public record AiVerifyRequest(
        String explanation,
        List<AiReferenceDto> references,
        String prediction,
        double confidence
) {
}
