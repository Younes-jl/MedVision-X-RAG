package com.medvision.patient.dto;

import java.time.Instant;
import java.util.List;

public record MedicalRecordResponse(
        Long patientId,
        String bloodGroup,
        String allergies,
        String chronicConditions,
        String emergencyContact,
        Instant updatedAt,
        List<MedicalNoteResponse> notes
) {
}
