package com.medvision.analysis.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.medvision.analysis.dto.AiExplainResponse;
import com.medvision.analysis.dto.AiPredictResponse;
import com.medvision.analysis.dto.AiVerifyResponse;
import com.medvision.analysis.dto.ModelEvaluationResponse;
import com.medvision.analysis.dto.ResultResponse;
import com.medvision.analysis.entity.AIModel;
import com.medvision.analysis.entity.AIModelEvaluation;
import com.medvision.analysis.entity.AIResult;
import com.medvision.analysis.entity.IdempotencyRecord;
import com.medvision.analysis.mapper.ResultMapper;
import com.medvision.analysis.repository.AIModelRepository;
import com.medvision.analysis.repository.AIResultRepository;
import com.medvision.analysis.repository.IdempotencyRecordRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;

@Service
public class AnalysisPersistenceService {

    private static final Logger log = LoggerFactory.getLogger(AnalysisPersistenceService.class);

    private final AIModelRepository modelRepository;
    private final AIResultRepository resultRepository;
    private final IdempotencyRecordRepository idempotencyRepository;
    private final ResultMapper mapper;
    private final ObjectMapper objectMapper;

    public AnalysisPersistenceService(AIModelRepository modelRepository,
                                      AIResultRepository resultRepository,
                                      IdempotencyRecordRepository idempotencyRepository,
                                      ResultMapper mapper,
                                      ObjectMapper objectMapper) {
        this.modelRepository = modelRepository;
        this.resultRepository = resultRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.mapper = mapper;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public ResultResponse saveCompletedAnalysis(Long examId,
                                                Long patientId,
                                                AiPredictResponse aiResponse,
                                                AiExplainResponse explainResponse,
                                                AiVerifyResponse verifyResponse,
                                                long elapsedMs,
                                                String idempotencyKey) {
        String modelName = aiResponse.model() != null ? aiResponse.model() : "resnet18";
        String modelVersion = aiResponse.modelVersion() != null ? aiResponse.modelVersion() : "v1";

        AIModel aiModel = modelRepository.findByNameAndVersion(modelName, modelVersion)
                .orElseGet(() -> {
                    AIModel created = new AIModel();
                    created.setName(modelName);
                    created.setVersion(modelVersion);
                    created.setArchitecture(modelName);
                    created.setActive(true);
                    return modelRepository.save(created);
                });

        AIResult result = new AIResult();
        result.setExamId(examId);
        result.setPatientId(patientId);
        result.setModelName(modelName);
        result.setModelVersion(modelVersion);
        result.setPrediction(aiResponse.prediction());
        result.setConfidence(aiResponse.confidence());
        result.setStatus(aiResponse.status() != null ? aiResponse.status() : "COMPLETED");
        result.setHeatmapBase64(aiResponse.heatmapBase64());
        result.setHeatmapRegion(aiResponse.heatmapRegion());
        result.setNoiseLevel(aiResponse.noiseLevel());
        if (explainResponse != null) {
            result.setExplanation(explainResponse.explanation());
            result.setExplanationMode(explainResponse.mode());
            result.setDisclaimer(explainResponse.disclaimer());
            result.setCitationsJson(toJsonOrNull(explainResponse.citations()));
            result.setReferencesJson(toJsonOrNull(explainResponse.references()));
        } else {
            result.setExplanationMode("PENDING");
        }
        if (verifyResponse != null) {
            result.setVerificationStatus(verifyResponse.verification_status());
        } else if (explainResponse == null) {
            result.setVerificationStatus("PENDING");
        }
        result.setAiModel(aiModel);
        result.setProcessingTimeMs(Math.max(1L, elapsedMs));
        if (aiResponse.modelEvaluations() != null) {
            result.setModelEvaluations(new ArrayList<>(aiResponse.modelEvaluations().stream()
                    .map(this::toEntity)
                    .toList()));
        }

        AIResult saved = resultRepository.save(result);

        if (idempotencyKey != null) {
            IdempotencyRecord record = new IdempotencyRecord();
            record.setIdempotencyKey(idempotencyKey);
            record.setExamId(examId);
            record.setResultId(saved.getId());
            idempotencyRepository.save(record);
        }

        return mapper.toResponse(saved);
    }

    @Transactional
    public void markExplanationPending(Long resultId) {
        resultRepository.findById(resultId).ifPresent(result -> {
            result.setExplanationMode("PENDING");
            result.setVerificationStatus("PENDING");
            resultRepository.save(result);
        });
    }

    @Transactional
    public void updateExplanation(Long resultId,
                                  AiExplainResponse explainResponse,
                                  AiVerifyResponse verifyResponse) {
        resultRepository.findById(resultId).ifPresent(result -> {
            if (explainResponse != null && explainResponse.explanation() != null) {
                result.setExplanation(explainResponse.explanation());
                result.setExplanationMode(explainResponse.mode());
                result.setDisclaimer(explainResponse.disclaimer());
                result.setCitationsJson(toJsonOrNull(explainResponse.citations()));
                result.setReferencesJson(toJsonOrNull(explainResponse.references()));
                result.setVerificationStatus(verifyResponse != null
                        ? verifyResponse.verification_status()
                        : null);
            } else {
                result.setExplanationMode("FAILED");
                result.setVerificationStatus(null);
            }
            resultRepository.save(result);
        });
    }

    @Transactional
    public ResultResponse saveFailedAnalysis(Long examId,
                                             Long patientId,
                                             String reason,
                                             long elapsedMs) {
        AIResult failed = new AIResult();
        failed.setExamId(examId);
        failed.setPatientId(patientId);
        failed.setModelName("unavailable");
        failed.setModelVersion("N/A");
        failed.setPrediction("FAILED");
        failed.setConfidence(0.0);
        failed.setStatus("FAILED");
        failed.setExplanation("Service IA indisponible : " + reason);
        failed.setProcessingTimeMs(Math.max(1L, elapsedMs));
        return mapper.toResponse(resultRepository.save(failed));
    }

    private AIModelEvaluation toEntity(ModelEvaluationResponse evaluation) {
        return new AIModelEvaluation(
                evaluation.modelName(),
                evaluation.prediction(),
                evaluation.confidence(),
                evaluation.status(),
                evaluation.message()
        );
    }

    private String toJsonOrNull(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            log.warn("Impossible de sérialiser le champ JSON : {}", ex.getMessage());
            return null;
        }
    }
}
