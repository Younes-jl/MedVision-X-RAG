package com.medvision.auth.dto;

import com.medvision.auth.entity.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record UserRequest(
        @NotBlank(message = "Le nom d'utilisateur est obligatoire")
        @Size(min = 3, max = 64, message = "Le nom d'utilisateur doit contenir entre 3 et 64 caractères")
        String username,

        @NotBlank(message = "Le mot de passe est obligatoire")
        @Size(min = 6, max = 100, message = "Le mot de passe doit contenir au moins 6 caractères")
        String password,

        @NotBlank(message = "Le nom complet est obligatoire")
        @Size(max = 120)
        String fullName,

        @NotBlank(message = "L'email est obligatoire")
        @Email(message = "Format d'email invalide")
        String email,

        @NotNull(message = "Le rôle est obligatoire")
        Role role,

        Long patientId
) {
    public UserRequest(String username, String password, String fullName, String email, Role role) {
        this(username, password, fullName, email, role, null);
    }
}
