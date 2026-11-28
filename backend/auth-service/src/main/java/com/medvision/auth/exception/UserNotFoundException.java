package com.medvision.auth.exception;

public class UserNotFoundException extends RuntimeException {

    public UserNotFoundException(Long id) {
        super("Utilisateur introuvable avec l'identifiant : " + id);
    }

    public UserNotFoundException(String username) {
        super("Utilisateur introuvable : " + username);
    }
}
