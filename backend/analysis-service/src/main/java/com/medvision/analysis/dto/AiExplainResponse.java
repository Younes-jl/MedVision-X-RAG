package com.medvision.analysis.dto;

import java.util.List;

public record AiExplainResponse(
        String prediction,
        double confidence,
        String explanation,
        List<String> citations,
        List<AiReferenceDto> references,
        String mode,
        String disclaimer
) {
}
