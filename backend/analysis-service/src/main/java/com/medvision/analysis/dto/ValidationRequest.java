package com.medvision.analysis.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record ValidationRequest(
        @NotBlank(message = "Le statut de validation est obligatoire")
        @Pattern(regexp = "^(?i)(VALIDATED|PUBLISHED)$", message = "Statut autorisé : VALIDATED ou PUBLISHED")
        String status,

        String doctorComment,

        @Email(message = "Format d'email invalide")
        String recipientEmail
) {
}
