package com.medvision.patient.exception;

public class PatientNotFoundException extends RuntimeException {

    public PatientNotFoundException(Long id) {
        super("Patient introuvable avec l'identifiant : " + id);
    }

    public PatientNotFoundException(String code) {
        super("Patient introuvable avec le code : " + code);
    }
}
