package com.medvision.analysis.client;

import com.medvision.analysis.dto.AiPredictRequest;
import com.medvision.analysis.dto.AiPredictResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.Map;

@FeignClient(name = "ai-service", path = "/api/ai")
public interface AiInferenceClient {

    @PostMapping("/predict")
    AiPredictResponse predict(@RequestBody AiPredictRequest request);

    @GetMapping("/model-info")
    Map<String, Object> modelInfo();
}
