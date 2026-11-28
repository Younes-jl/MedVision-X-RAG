package com.medvision.analysis.client;

import com.medvision.analysis.dto.PatientSummaryDto;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.Map;

@FeignClient(name = "patient-service", path = "/api/patients")
public interface PatientClient {

    @GetMapping("/{id}")
    PatientSummaryDto getPatientById(@PathVariable("id") Long id);

    @GetMapping("/count")
    Map<String, Long> getPatientCount();
}
