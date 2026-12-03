package com.medvision.analysis.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

@Embeddable
public class AIModelEvaluation {

    @Column(name = "model_name", nullable = false, length = 64)
    private String modelName;

    @Column(length = 32)
    private String prediction;

    private Double confidence;

    @Column(nullable = false, length = 32)
    private String status;

    @Column(length = 255)
    private String message;

    protected AIModelEvaluation() {
    }

    public AIModelEvaluation(String modelName, String prediction, Double confidence, String status, String message) {
        this.modelName = modelName;
        this.prediction = prediction;
        this.confidence = confidence;
        this.status = status;
        this.message = message;
    }

    public String getModelName() {
        return modelName;
    }

    public String getPrediction() {
        return prediction;
    }

    public Double getConfidence() {
        return confidence;
    }

    public String getStatus() {
        return status;
    }

    public String getMessage() {
        return message;
    }
}
