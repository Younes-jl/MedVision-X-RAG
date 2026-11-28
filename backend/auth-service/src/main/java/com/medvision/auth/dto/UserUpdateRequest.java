package com.medvision.auth.dto;

import com.medvision.auth.entity.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UserUpdateRequest(
        @NotBlank(message = "Le nom complet est obligatoire")
        @Size(max = 120)
        String fullName,

        @NotBlank(message = "L'email est obligatoire")
        @Email(message = "Format d'email invalide")
        String email,

        @NotNull(message = "Le rôle est obligatoire")
        Role role,

        Boolean active,

        @Size(min = 6, max = 100, message = "Le mot de passe doit contenir au moins 6 caractères")
        String password
) {
}
