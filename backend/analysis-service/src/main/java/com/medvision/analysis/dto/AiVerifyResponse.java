package com.medvision.analysis.dto;

public record AiVerifyResponse(
        String verification_status,
        Integer supported_claims,
        Integer contradicted_claims,
        Integer total_claims,
        Double faithfulness_score,
        String nli_backend
) {
}
