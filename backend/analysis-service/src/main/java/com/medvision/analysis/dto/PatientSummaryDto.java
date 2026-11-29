package com.medvision.analysis.dto;

public record PatientSummaryDto(
        Long id,
        String patientCode,
        String firstName,
        String lastName,
        Integer birthYear,
        String gender,
        String email,
        boolean archived
) {
    public PatientSummaryDto(Long id,
                             String patientCode,
                             String firstName,
                             String lastName,
                             Integer birthYear,
                             String gender,
                             boolean archived) {
        this(id, patientCode, firstName, lastName, birthYear, gender, null, archived);
    }
}
