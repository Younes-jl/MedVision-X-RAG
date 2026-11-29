package com.medvision.patient.mapper;

import com.medvision.patient.dto.PatientRequest;
import com.medvision.patient.dto.PatientResponse;
import com.medvision.patient.entity.Patient;
import org.springframework.stereotype.Component;

import java.util.Locale;

@Component
public class PatientMapper {

    public Patient toEntity(PatientRequest request) {
        Patient patient = new Patient();
        applyRequest(patient, request);
        return patient;
    }

    public void applyRequest(Patient patient, PatientRequest request) {
        patient.setFirstName(request.firstName().trim());
        patient.setLastName(request.lastName().trim());
        patient.setBirthYear(request.birthYear());
        patient.setGender(normalizeGender(request.gender()));
        if (request.email() != null && !request.email().isBlank()) {
            patient.setEmail(request.email().trim().toLowerCase(Locale.ROOT));
        } else if (request.email() != null) {
            patient.setEmail(null);
        }
    }

    public PatientResponse toResponse(Patient patient) {
        return new PatientResponse(
                patient.getId(),
                patient.getPatientCode(),
                patient.getFirstName(),
                patient.getLastName(),
                patient.getBirthYear(),
                patient.getGender(),
                patient.getEmail(),
                patient.isArchived(),
                patient.getCreatedAt(),
                patient.getUpdatedAt()
        );
    }

    private String normalizeGender(String rawGender) {
        String normalized = rawGender.trim().toUpperCase(Locale.ROOT);
        if ("MALE".equals(normalized)) {
            return "M";
        }
        if ("FEMALE".equals(normalized)) {
            return "F";
        }
        return normalized;
    }
}
