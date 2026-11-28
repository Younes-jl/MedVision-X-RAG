package com.medvision.exam.exception;

public class PatientArchivedException extends RuntimeException {

    public PatientArchivedException(Long patientId) {
        super("Impossible de créer un examen pour le patient archivé : " + patientId);
    }
}
