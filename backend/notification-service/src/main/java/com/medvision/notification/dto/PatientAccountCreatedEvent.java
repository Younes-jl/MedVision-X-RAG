package com.medvision.notification.dto;

import java.time.Instant;

public record PatientAccountCreatedEvent(
        Long userId,
        Long patientId,
        String username,
        String password,
        String fullName,
        String email,
        Instant timestamp
) {
}
