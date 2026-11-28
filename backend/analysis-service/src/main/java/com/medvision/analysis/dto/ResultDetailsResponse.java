package com.medvision.analysis.dto;

import java.util.List;

public record ResultDetailsResponse(
        ResultResponse result,
        ExamSummaryDto exam,
        PatientSummaryDto patient,
        List<String> warnings,
        boolean partial
) {
}
