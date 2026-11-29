package com.medvision.analysis.mapper;

import com.medvision.analysis.dto.ResultResponse;
import com.medvision.analysis.entity.AIResult;
import org.springframework.stereotype.Component;

@Component
public class ResultMapper {

    public ResultResponse toResponse(AIResult result) {
        return new ResultResponse(
                result.getId(),
                result.getExamId(),
                result.getPatientId(),
                result.getModelName(),
                result.getModelVersion(),
                result.getPrediction(),
                result.getConfidence(),
                result.getStatus(),
                result.getHeatmapBase64(),
                result.getHeatmapRegion(),
                result.getExplanation(),
                result.getVerificationStatus(),
                result.getValidationStatus() != null ? result.getValidationStatus() : "DRAFT",
                result.getDoctorComment(),
                result.getValidatedBy(),
                result.getValidatedAt(),
                result.getPublishedAt(),
                result.getProcessingTimeMs(),
                result.getCreatedAt()
        );
    }
}
