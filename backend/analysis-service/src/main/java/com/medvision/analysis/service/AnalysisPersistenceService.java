package com.medvision.analysis.service;

import com.medvision.analysis.dto.AiPredictResponse;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;

@Service
public class AnalysisPersistenceService {

    private final AIModelRepository modelRepository;
    private final AIResultRepository resultRepository;
    private final IdempotencyRecordRepository idempotencyRepository;
    private final ResultMapper mapper;

    public AnalysisPersistenceService(AIModelRepository modelRepository,
                                      AIResultRepository resultRepository,
                                      IdempotencyRecordRepository idempotencyRepository,
                                      ResultMapper mapper) {
        this.modelRepository = modelRepository;
        this.resultRepository = resultRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.mapper = mapper;
    }

    @Transactional
    public ResultResponse saveCompletedAnalysis(Long examId,
                                                Long patientId,
                                                AiPredictResponse aiResponse,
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
}
