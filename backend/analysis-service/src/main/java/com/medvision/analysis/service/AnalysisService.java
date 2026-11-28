package com.medvision.analysis.service;

import com.medvision.analysis.client.ResilientClientsService;
import com.medvision.analysis.dto.AiPredictResponse;
import com.medvision.analysis.dto.AnalysisCompletedEvent;
import com.medvision.analysis.dto.DashboardSummaryResponse;
import com.medvision.analysis.dto.ExamSummaryDto;
import com.medvision.analysis.dto.PatientSummaryDto;
import com.medvision.analysis.dto.ResultDetailsResponse;
import com.medvision.analysis.dto.ResultResponse;
import com.medvision.analysis.entity.AIModel;
import com.medvision.analysis.entity.AIResult;
import com.medvision.analysis.entity.IdempotencyRecord;
import com.medvision.analysis.exception.BadRequestException;
import com.medvision.analysis.exception.IdempotencyConflictException;
import com.medvision.analysis.exception.ResourceNotFoundException;
import com.medvision.analysis.exception.UpstreamUnavailableException;
import com.medvision.analysis.mapper.ResultMapper;
import com.medvision.analysis.repository.AIModelRepository;
import com.medvision.analysis.repository.AIResultRepository;
import com.medvision.analysis.repository.IdempotencyRecordRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class AnalysisService {

    private static final Logger log = LoggerFactory.getLogger(AnalysisService.class);

    private final AIResultRepository resultRepository;
    private final AIModelRepository modelRepository;
    private final IdempotencyRecordRepository idempotencyRepository;
    private final AnalysisPersistenceService persistenceService;
    private final ResilientClientsService clients;
    private final ResultMapper mapper;
    private final RabbitTemplate rabbitTemplate;
    private final String exchange;
    private final String routingKey;
    private final String defaultRecipient;

    public AnalysisService(AIResultRepository resultRepository,
                           AIModelRepository modelRepository,
                           IdempotencyRecordRepository idempotencyRepository,
                           AnalysisPersistenceService persistenceService,
                           ResilientClientsService clients,
                           ResultMapper mapper,
                           RabbitTemplate rabbitTemplate,
                           @Value("${app.rabbitmq.exchange:medvision.events}") String exchange,
                           @Value("${app.rabbitmq.routing-key:analysis.completed}") String routingKey,
                           @Value("${app.notification.default-recipient:radiology@medvision.local}") String defaultRecipient) {
        this.resultRepository = resultRepository;
        this.modelRepository = modelRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.persistenceService = persistenceService;
        this.clients = clients;
        this.mapper = mapper;
        this.rabbitTemplate = rabbitTemplate;
        this.exchange = exchange;
        this.routingKey = routingKey;
        this.defaultRecipient = defaultRecipient;
    }

    public record AnalysisRunOutcome(ResultResponse result, boolean replayed) {
    }

    public AnalysisRunOutcome analyze(Long examId, String rawIdempotencyKey) {
        String idempotencyKey = (rawIdempotencyKey == null || rawIdempotencyKey.isBlank())
                ? null
                : rawIdempotencyKey.trim();

        if (idempotencyKey != null) {
            Optional<ResultResponse> replayed = resolveExistingIdempotency(idempotencyKey, examId);
            if (replayed.isPresent()) {
                return new AnalysisRunOutcome(replayed.get(), true);
            }
        }

        ExamSummaryDto exam = clients.getExamOrThrow(examId);
        if (exam.latestImageId() == null) {
            throw new BadRequestException("Aucune radiographie associée à l'examen " + examId);
        }

        byte[] imageBytes = clients.getImageBytesOrThrow(exam.latestImageId());
        String base64Image = Base64.getEncoder().encodeToString(imageBytes);

        long t0 = System.currentTimeMillis();
        AiPredictResponse prediction;
        try {
            prediction = clients.predictOrThrow(base64Image);
        } catch (UpstreamUnavailableException aiEx) {
            long elapsedMs = System.currentTimeMillis() - t0;
            log.error("Service IA indisponible pour l'examen {} : {}", examId, aiEx.getMessage());
            persistenceService.saveFailedAnalysis(
                    examId, exam.patientId(), aiEx.getMessage(), elapsedMs);
            throw aiEx;
        } catch (Exception aiEx) {
            long elapsedMs = System.currentTimeMillis() - t0;
            log.error("Service IA indisponible pour l'examen {} : {}", examId, aiEx.getMessage());
            persistenceService.saveFailedAnalysis(
                    examId, exam.patientId(), aiEx.getMessage(), elapsedMs);
            throw new UpstreamUnavailableException("ai-service", aiEx);
        }
        long elapsedMs = System.currentTimeMillis() - t0;

        ResultResponse saved;
        try {
            saved = persistenceService.saveCompletedAnalysis(
                    examId,
                    exam.patientId(),
                    prediction,
                    elapsedMs,
                    idempotencyKey
            );
        } catch (DataIntegrityViolationException ex) {
            if (idempotencyKey != null) {
                Optional<ResultResponse> winner = resolveExistingIdempotency(idempotencyKey, examId);
                if (winner.isPresent()) {
                    return new AnalysisRunOutcome(winner.get(), true);
                }
            }
            throw ex;
        }

        clients.tryMarkExamAnalyzed(examId);
        publishCompletionEvent(saved);

        return new AnalysisRunOutcome(saved, false);
    }

    @Transactional(readOnly = true)
    public List<ResultResponse> findAll() {
        return resultRepository.findAllByOrderByCreatedAtDescIdDesc()
                .stream()
                .map(mapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ResultResponse findById(Long id) {
        return resultRepository.findById(id)
                .map(mapper::toResponse)
                .orElseThrow(() -> new ResourceNotFoundException("Résultat d'analyse introuvable : " + id));
    }

    @Transactional(readOnly = true)
    public List<ResultResponse> findByPatientId(Long patientId) {
        return resultRepository.findByPatientIdOrderByCreatedAtDescIdDesc(patientId)
                .stream()
                .map(mapper::toResponse)
                .toList();
    }

    public ResultDetailsResponse getResultDetails(Long id) {
        ResultResponse result = findById(id);
        List<String> warnings = new ArrayList<>();

        Optional<ExamSummaryDto> exam = clients.tryGetExam(result.examId());
        if (exam.isEmpty()) {
            warnings.add("exam-service indisponible ou examen absent");
        }

        Optional<PatientSummaryDto> patient = clients.tryGetPatient(result.patientId());
        if (patient.isEmpty()) {
            warnings.add("patient-service indisponible ou patient absent");
        }

        boolean partial = !warnings.isEmpty();
        return new ResultDetailsResponse(
                result,
                exam.orElse(null),
                patient.orElse(null),
                warnings,
                partial
        );
    }

    public DashboardSummaryResponse getDashboardSummary() {
        List<AIResult> allResults = resultRepository.findAllByOrderByCreatedAtDescIdDesc();
        List<AIResult> completedResults = allResults.stream()
                .filter(r -> !"FAILED".equalsIgnoreCase(r.getStatus()))
                .toList();
        long total = completedResults.size();
        long pneumoniaCount = completedResults.stream()
                .filter(r -> "PNEUMONIA".equalsIgnoreCase(r.getPrediction()))
                .count();
        long normalCount = completedResults.stream()
                .filter(r -> "NORMAL".equalsIgnoreCase(r.getPrediction()))
                .count();
        double avgConfidence = completedResults.stream()
                .mapToDouble(AIResult::getConfidence)
                .average()
                .orElse(0.0);

        Map<String, Long> breakdown = new LinkedHashMap<>();
        breakdown.put("PNEUMONIA", pneumoniaCount);
        breakdown.put("NORMAL", normalCount);

        List<ResultResponse> recent = completedResults.stream()
                .limit(10)
                .map(mapper::toResponse)
                .toList();

        Long totalPatients = clients.tryGetPatientTotalCount();
        Long totalExams = clients.tryGetExamTotalCount();

        return new DashboardSummaryResponse(
                total,
                pneumoniaCount,
                normalCount,
                Math.round(avgConfidence * 10000.0) / 10000.0,
                totalPatients,
                totalExams,
                breakdown,
                recent
        );
    }

    @Transactional(readOnly = true)
    public List<AIModel> listModels() {
        return modelRepository.findAll();
    }

    private Optional<ResultResponse> resolveExistingIdempotency(String key, Long examId) {
        Optional<IdempotencyRecord> existing = idempotencyRepository.findByIdempotencyKey(key);
        if (existing.isEmpty()) {
            return Optional.empty();
        }
        IdempotencyRecord record = existing.get();
        if (!record.getExamId().equals(examId)) {
            throw new IdempotencyConflictException(
                    "Clé d'idempotence déjà associée à l'examen " + record.getExamId());
        }
        return resultRepository.findById(record.getResultId()).map(mapper::toResponse);
    }

    private void publishCompletionEvent(ResultResponse result) {
        Optional<PatientSummaryDto> patientOpt = clients.tryGetPatient(result.patientId());
        String patientCode = patientOpt.map(PatientSummaryDto::patientCode).orElse("N/A");
        String patientName = patientOpt
                .map(p -> p.firstName() + " " + p.lastName())
                .orElse("Patient #" + result.patientId());

        AnalysisCompletedEvent event = new AnalysisCompletedEvent(
                result.id(),
                result.examId(),
                result.patientId(),
                patientCode,
                patientName,
                result.prediction(),
                result.confidence(),
                result.modelName(),
                result.heatmapRegion() != null ? result.heatmapRegion() : "",
                defaultRecipient,
                Instant.now()
        );

        try {
            rabbitTemplate.convertAndSend(exchange, routingKey, event);
        } catch (Exception ex) {
            log.warn("Publication RabbitMQ ignorée (résultat {} déjà sauvegardé) : {}",
                    result.id(), ex.getMessage());
        }
    }
}
