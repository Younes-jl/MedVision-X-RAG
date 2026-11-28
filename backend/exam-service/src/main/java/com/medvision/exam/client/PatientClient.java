package com.medvision.exam.client;

import com.medvision.exam.dto.PatientSummaryDto;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@FeignClient(name = "patient-service", path = "/api/patients")
public interface PatientClient {

    @GetMapping("/{id}")
    PatientSummaryDto getPatientById(@PathVariable("id") Long id);
}
