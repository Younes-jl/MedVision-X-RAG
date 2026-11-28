package com.medvision.analysis.dto;

import java.util.List;
import java.util.Map;

public record DashboardSummaryResponse(
        long totalAnalyses,
        long pneumoniaCount,
        long normalCount,
        double averageConfidence,
        Long totalPatients,
        Long totalExams,
        Map<String, Long> predictionBreakdown,
        List<ResultResponse> recentResults
) {
}
