package com.medvision.patient.dto;

import java.time.Instant;

public record PatientResponse(
        Long id,
        String patientCode,
        String firstName,
        String lastName,
        Integer birthYear,
        String gender,
        String email,
        boolean archived,
        Instant createdAt,
        Instant updatedAt
) {
    public PatientResponse(Long id,
                           String patientCode,
                           String firstName,
                           String lastName,
                           Integer birthYear,
                           String gender,
                           boolean archived,
                           Instant createdAt,
                           Instant updatedAt) {
        this(id, patientCode, firstName, lastName, birthYear, gender, null, archived, createdAt, updatedAt);
    }
}
