package com.medvision.exam.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public record ExamRequest(
        @NotNull(message = "L'identifiant du patient est obligatoire")
        Long patientId,

        Instant examDate,

        @Size(max = 40, message = "La modalité ne peut pas dépasser 40 caractères")
        String modality,

        @Size(max = 2000, message = "Les notes cliniques ne peuvent pas dépasser 2000 caractères")
        String clinicalNotes
) {
}
