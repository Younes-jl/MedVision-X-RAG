package com.medvision.analysis.service;

import com.medvision.analysis.client.ResilientClientsService;
import com.medvision.analysis.dto.AiExplainResponse;
import com.medvision.analysis.dto.AiPredictResponse;
import com.medvision.analysis.dto.AiVerifyResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

@Service
public class AsyncRagService {

    private static final Logger log = LoggerFactory.getLogger(AsyncRagService.class);

    private final ResilientClientsService clients;
    private final AnalysisPersistenceService persistenceService;

    public AsyncRagService(ResilientClientsService clients,
                           AnalysisPersistenceService persistenceService) {
        this.clients = clients;
        this.persistenceService = persistenceService;
    }

    @Async
    public void generateAndPersistExplanationAsync(Long resultId, AiPredictResponse prediction) {
        try {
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

            persistenceService.updateExplanation(resultId, explainResponse, verifyResponse);
        } catch (Exception ex) {
            log.warn("Échec de la génération asynchrone RAG pour le résultat {} : {}", resultId, ex.getMessage());
            persistenceService.updateExplanation(resultId, null, null);
        }
    }
}
