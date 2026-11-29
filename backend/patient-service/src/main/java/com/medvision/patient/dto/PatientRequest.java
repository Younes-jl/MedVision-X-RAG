package com.medvision.patient.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record PatientRequest(
        @NotBlank(message = "Le prénom est obligatoire")
        @Size(max = 100, message = "Le prénom ne peut pas dépasser 100 caractères")
        String firstName,

        @NotBlank(message = "Le nom est obligatoire")
        @Size(max = 100, message = "Le nom ne peut pas dépasser 100 caractères")
        String lastName,

        @NotNull(message = "L'année de naissance est obligatoire")
        @Min(value = 1900, message = "L'année de naissance doit être >= 1900")
        @Max(value = 2100, message = "L'année de naissance doit être <= 2100")
        Integer birthYear,

        @NotBlank(message = "Le genre est obligatoire")
        @Pattern(regexp = "(?i)^(M|F|MALE|FEMALE|OTHER)$", message = "Genre invalide (M, F ou OTHER)")
        String gender,

        @Email(message = "Format d'email invalide")
        @Size(max = 160)
        String email
) {
    public PatientRequest(String firstName, String lastName, Integer birthYear, String gender) {
        this(firstName, lastName, birthYear, gender, null);
    }
}
