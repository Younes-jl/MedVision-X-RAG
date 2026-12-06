package com.medvision.analysis.service;

import com.medvision.analysis.client.ResilientClientsService;
import com.medvision.analysis.dto.AiExplainResponse;
import com.medvision.analysis.dto.AiPredictResponse;
import com.medvision.analysis.dto.AiVerifyResponse;
import com.medvision.analysis.dto.AnalysisCompletedEvent;
import com.medvision.analysis.dto.DashboardSummaryResponse;
import com.medvision.analysis.dto.ExamSummaryDto;
import com.medvision.analysis.dto.PatientSummaryDto;
import com.medvision.analysis.dto.ResultDetailsResponse;
import com.medvision.analysis.dto.ResultResponse;
import com.medvision.analysis.dto.ValidationRequest;
import com.medvision.analysis.entity.AIModel;
import com.medvision.analysis.entity.AIResult;
import com.medvision.analysis.entity.IdempotencyRecord;
import com.medvision.analysis.exception.BadRequestException;
import com.medvision.analysis.exception.ForbiddenException;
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
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
public class AnalysisService {

    private static final Logger log = LoggerFactory.getLogger(AnalysisService.class);

    private final AIResultRepository resultRepository;
    private final AIModelRepository modelRepository;
    private final IdempotencyRecordRepository idempotencyRepository;
    private final AnalysisPersistenceService persistenceService;
    private final AsyncRagService asyncRagService;
    private final ResilientClientsService clients;
    private final ResultMapper mapper;
    private final ReportPdfService pdfService;
    private final RabbitTemplate rabbitTemplate;
    private final String exchange;
    private final String routingKey;
    private final String defaultRecipient;
    private final boolean asyncRagEnabled;

    public AnalysisService(AIResultRepository resultRepository,
                           AIModelRepository modelRepository,
                           IdempotencyRecordRepository idempotencyRepository,
                           AnalysisPersistenceService persistenceService,
                           AsyncRagService asyncRagService,
                           ResilientClientsService clients,
                           ResultMapper mapper,
                           ReportPdfService pdfService,
                           RabbitTemplate rabbitTemplate,
                           @Value("${app.rabbitmq.exchange:medvision.events}") String exchange,
                           @Value("${app.rabbitmq.routing-key:analysis.completed}") String routingKey,
                           @Value("${app.notification.default-recipient:radiology@medvision.local}") String defaultRecipient,
                           @Value("${app.analysis.async-rag:true}") boolean asyncRagEnabled) {
        this.resultRepository = resultRepository;
        this.modelRepository = modelRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.persistenceService = persistenceService;
        this.asyncRagService = asyncRagService;
        this.clients = clients;
        this.mapper = mapper;
        this.pdfService = pdfService;
        this.rabbitTemplate = rabbitTemplate;
        this.exchange = exchange;
        this.routingKey = routingKey;
        this.defaultRecipient = defaultRecipient;
        this.asyncRagEnabled = asyncRagEnabled;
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

        Optional<AIResult> existingCompleted =
                resultRepository.findFirstByExamIdAndStatusOrderByCreatedAtDescIdDesc(examId, "COMPLETED");
        if (existingCompleted.isPresent()) {
            AIResult existing = existingCompleted.get();
            if ((existing.getExplanation() == null || existing.getExplanation().isBlank())
                    && !"PENDING".equalsIgnoreCase(existing.getExplanationMode())) {
                return new AnalysisRunOutcome(retryExplanation(existing.getId()), true);
            }
            return new AnalysisRunOutcome(mapper.toResponse(existing), true);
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

        AiExplainResponse explainResponse = null;
        AiVerifyResponse verifyResponse = null;
        if (!asyncRagEnabled) {
            explainResponse = clients.tryExplain(
                    prediction.prediction(),
                    prediction.confidence(),
                    prediction.heatmapRegion(),
                    prediction.noiseLevel()
            ).orElse(null);

            verifyResponse = (explainResponse != null && explainResponse.explanation() != null)
                    ? clients.tryVerify(
                            explainResponse.explanation(),
                            explainResponse.references(),
                            prediction.prediction(),
                            prediction.confidence()
                    ).orElse(null)
                    : null;
        }

        ResultResponse saved;
        try {
            saved = persistenceService.saveCompletedAnalysis(
                    examId,
                    exam.patientId(),
                    prediction,
                    explainResponse,
                    verifyResponse,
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

        if (asyncRagEnabled) {
            asyncRagService.generateAndPersistExplanationAsync(saved.id(), prediction);
        }

        clients.tryMarkExamAnalyzed(examId);
        publishEvent(saved, "AI_COMPLETED", null, null);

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

    public ResultResponse retryExplanation(Long id) {
        AIResult result = resultRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Résultat d'analyse introuvable : " + id));
        if (!"COMPLETED".equalsIgnoreCase(result.getStatus())) {
            throw new BadRequestException("Impossible de générer une explication RAG pour un résultat non terminé.");
        }

        persistenceService.markExplanationPending(result.getId());
        AiPredictResponse prediction = new AiPredictResponse(
                result.getPrediction(),
                result.getConfidence(),
                result.getModelName(),
                result.getModelVersion(),
                result.getStatus(),
                result.getHeatmapBase64(),
                result.getHeatmapRegion(),
                result.getNoiseLevel(),
                List.of()
        );
        if (asyncRagEnabled) {
            asyncRagService.generateAndPersistExplanationAsync(result.getId(), prediction);
        } else {
            AiExplainResponse explainResponse = clients.tryExplain(
                    prediction.prediction(),
                    prediction.confidence(),
                    prediction.heatmapRegion(),
                    prediction.noiseLevel()
            ).orElse(null);
            AiVerifyResponse verifyResponse = (explainResponse != null && explainResponse.explanation() != null)
                    ? clients.tryVerify(
                            explainResponse.explanation(),
                            explainResponse.references(),
                            prediction.prediction(),
                            prediction.confidence()
                    ).orElse(null)
                    : null;
            persistenceService.updateExplanation(result.getId(), explainResponse, verifyResponse);
        }
        return findById(id);
    }

    @Transactional(readOnly = true)
    public List<ResultResponse> findByExamId(Long examId) {
        return resultRepository.findByExamIdOrderByCreatedAtDescIdDesc(examId)
                .stream()
                .map(mapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ResultResponse> findByPatientId(Long patientId, String authRole, String authPatientId) {
        if ("PATIENT".equalsIgnoreCase(authRole)) {
            enforcePatientOwnership(patientId, authPatientId);
            return resultRepository.findByPatientIdOrderByCreatedAtDescIdDesc(patientId)
                    .stream()
                    .filter(r -> "PUBLISHED".equalsIgnoreCase(r.getValidationStatus()))
                    .map(mapper::toResponse)
                    .map(ResultResponse::withoutModelEvaluations)
                    .toList();
        }
        return resultRepository.findByPatientIdOrderByCreatedAtDescIdDesc(patientId)
                .stream()
                .map(mapper::toResponse)
                .toList();
    }

    public ResultDetailsResponse getResultDetails(Long id, String authRole, String authPatientId) {
        ResultResponse result = findById(id);
        if ("PATIENT".equalsIgnoreCase(authRole)) {
            enforcePatientOwnership(result.patientId(), authPatientId);
            if (!"PUBLISHED".equalsIgnoreCase(result.validationStatus())) {
                throw new ForbiddenException("Ce rapport n'a pas encore été publié par votre médecin.");
            }
            result = result.withoutModelEvaluations();
        }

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

    @Transactional
    public ResultResponse validateResult(Long id, ValidationRequest request, String validatorUsername) {
        AIResult existing = resultRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Résultat d'analyse introuvable : " + id));

        String targetStatus = request.status().trim().toUpperCase(Locale.ROOT);
        Instant now = Instant.now();

        existing.setValidationStatus(targetStatus);
        existing.setDoctorComment(request.doctorComment() != null ? request.doctorComment().trim() : null);
        existing.setValidatedBy((validatorUsername == null || validatorUsername.isBlank()) ? "doctor" : validatorUsername.trim());
        existing.setValidatedAt(now);
        if ("PUBLISHED".equals(targetStatus)) {
            existing.setPublishedAt(now);
        }

        ResultResponse saved = mapper.toResponse(resultRepository.save(existing));
        if ("PUBLISHED".equals(targetStatus)) {
            publishEvent(saved, "REPORT_PUBLISHED", saved.doctorComment(), request.recipientEmail());
        }
        return saved;
    }

    public byte[] generatePdfReport(Long id, String authRole, String authPatientId) {
        ResultDetailsResponse details = getResultDetails(id, authRole, authPatientId);
        return pdfService.generateReportPdf(details);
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

    private void enforcePatientOwnership(Long targetPatientId, String authPatientId) {
        if (authPatientId == null || authPatientId.isBlank() || !String.valueOf(targetPatientId).equals(authPatientId.trim())) {
            throw new ForbiddenException("Accès limité à votre propre dossier patient.");
        }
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

    private void publishEvent(ResultResponse result, String eventType, String doctorComment, String explicitEmail) {
        Optional<PatientSummaryDto> patientOpt = clients.tryGetPatient(result.patientId());
        String patientCode = patientOpt.map(PatientSummaryDto::patientCode).orElse("N/A");
        String patientName = patientOpt
                .map(p -> p.firstName() + " " + p.lastName())
                .orElse("Patient #" + result.patientId());

        String patientEmail = patientOpt.map(PatientSummaryDto::email).orElse(null);
        String recipient = (explicitEmail != null && !explicitEmail.isBlank())
                ? explicitEmail.trim()
                : ((patientEmail != null && !patientEmail.isBlank()) ? patientEmail.trim() : defaultRecipient);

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
                recipient,
                eventType,
                doctorComment,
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
