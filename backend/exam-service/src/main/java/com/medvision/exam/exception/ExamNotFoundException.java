package com.medvision.exam.exception;

public class ExamNotFoundException extends RuntimeException {

    public ExamNotFoundException(Long id) {
        super("Examen introuvable avec l'identifiant : " + id);
    }
}
