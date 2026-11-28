package com.medvision.patient.dto;

import java.time.Instant;

public record PatientResponse(
        Long id,
        String patientCode,
        String firstName,
        String lastName,
        Integer birthYear,
        String gender,
        boolean archived,
        Instant createdAt,
        Instant updatedAt
) {
}
