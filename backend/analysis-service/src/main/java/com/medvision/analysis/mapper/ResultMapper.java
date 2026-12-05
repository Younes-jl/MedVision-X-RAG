package com.medvision.analysis.mapper;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medvision.analysis.dto.AiReferenceDto;
import com.medvision.analysis.dto.ModelEvaluationResponse;
import com.medvision.analysis.dto.ResultResponse;
import com.medvision.analysis.entity.AIResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class ResultMapper {

    private static final Logger log = LoggerFactory.getLogger(ResultMapper.class);
    private static final TypeReference<List<String>> STRING_LIST = new TypeReference<>() {};
    private static final TypeReference<List<AiReferenceDto>> REF_LIST = new TypeReference<>() {};

    private final ObjectMapper objectMapper;

    public ResultMapper(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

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
                result.getCreatedAt(),
                result.getModelEvaluations().stream()
                        .map(evaluation -> new ModelEvaluationResponse(
                                evaluation.getModelName(),
                                evaluation.getPrediction(),
                                evaluation.getConfidence(),
                                evaluation.getStatus(),
                                evaluation.getMessage()))
                        .toList(),
                result.getNoiseLevel(),
                result.getExplanationMode(),
                readJsonList(result.getCitationsJson(), STRING_LIST),
                readJsonList(result.getReferencesJson(), REF_LIST),
                result.getDisclaimer()
        );
    }

    private <T> List<T> readJsonList(String json, TypeReference<List<T>> typeRef) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            List<T> parsed = objectMapper.readValue(json, typeRef);
            return parsed != null ? parsed : List.of();
        } catch (Exception ex) {
            log.warn("Impossible de désérialiser le JSON de résultat : {}", ex.getMessage());
            return List.of();
        }
    }
}
