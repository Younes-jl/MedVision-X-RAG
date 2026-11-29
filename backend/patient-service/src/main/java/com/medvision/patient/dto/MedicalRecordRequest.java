package com.medvision.patient.dto;

import jakarta.validation.constraints.Size;

public record MedicalRecordRequest(
        @Size(max = 16)
        String bloodGroup,

        String allergies,

        String chronicConditions,

        @Size(max = 160)
        String emergencyContact
) {
}
