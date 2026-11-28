package com.medvision.exam.exception;

public class PatientReferenceNotFoundException extends RuntimeException {

    public PatientReferenceNotFoundException(Long patientId) {
        super("Patient introuvable dans patient-service : " + patientId);
    }
}
