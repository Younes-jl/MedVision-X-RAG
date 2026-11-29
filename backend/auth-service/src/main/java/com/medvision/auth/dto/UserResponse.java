package com.medvision.auth.dto;

import com.medvision.auth.entity.Role;

import java.time.Instant;

public record UserResponse(
        Long id,
        String username,
        String fullName,
        String email,
        Role role,
        Long patientId,
        boolean active,
        Instant createdAt
) {
    public UserResponse(Long id, String username, String fullName, String email, Role role, boolean active, Instant createdAt) {
        this(id, username, fullName, email, role, null, active, createdAt);
    }
}
