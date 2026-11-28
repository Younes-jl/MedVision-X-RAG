package com.medvision.exam.dto;

public record PatientSummaryDto(
        Long id,
        String patientCode,
        String firstName,
        String lastName,
        Integer birthYear,
        String gender,
        boolean archived
) {
}
