package com.medvision.exam.client;

import com.medvision.exam.dto.PatientSummaryDto;
import com.medvision.exam.exception.PatientReferenceNotFoundException;
import com.medvision.exam.exception.UpstreamUnavailableException;
import feign.FeignException;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import io.github.resilience4j.retry.annotation.Retry;
import org.springframework.stereotype.Service;

@Service
public class PatientLookupService {

    private final PatientClient patientClient;

    public PatientLookupService(PatientClient patientClient) {
        this.patientClient = patientClient;
    }

    @CircuitBreaker(name = "patientService", fallbackMethod = "onPatientUnavailable")
    @Retry(name = "patientService")
    public PatientSummaryDto verifyPatientExists(Long patientId) {
        return patientClient.getPatientById(patientId);
    }

    @SuppressWarnings("unused")
    private PatientSummaryDto onPatientUnavailable(Long patientId, FeignException.NotFound notFound) {
        throw new PatientReferenceNotFoundException(patientId);
    }

    @SuppressWarnings("unused")
    private PatientSummaryDto onPatientUnavailable(Long patientId, Throwable cause) {
        throw new UpstreamUnavailableException("patient-service", cause);
    }
}
