package com.medvision.patient.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record MedicalNoteRequest(
        @NotBlank(message = "Le titre de la note est obligatoire")
        @Size(max = 160)
        String title,

        @NotBlank(message = "Le contenu de la note est obligatoire")
        String content
) {
}
