package org.example.service;

import java.nio.charset.StandardCharsets;

/** Validation rules for user data, shared by self-registration and admin user management. */
final class UserRules {

    static final int MIN_PASSWORD_LENGTH = 6;
    static final int MAX_PASSWORD_BYTES = 72; // BCrypt ignores anything beyond 72 bytes
    static final int MAX_FIELD_LENGTH = 100;  // matches the users.name / users.email columns
    static final String DUPLICATE_EMAIL = "Ya existe una cuenta con ese email.";

    private UserRules() {
    }

    static String normalizeName(String name) {
        return name == null ? "" : name.trim();
    }

    static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }

    /** Validates already-normalized name and email. */
    static void validateNameAndEmail(String name, String email) {
        if (name.isEmpty()) {
            throw new IllegalArgumentException("El nombre es obligatorio.");
        }
        if (!email.contains("@") || email.startsWith("@") || email.endsWith("@")) {
            throw new IllegalArgumentException("El email no es válido.");
        }
    }

    static void validatePassword(String password) {
        if (password != null && password.isBlank() && !password.isEmpty()) {
            throw new IllegalArgumentException("La contraseña no puede estar en blanco.");
        }
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalArgumentException(
                    "La contraseña debe tener al menos " + MIN_PASSWORD_LENGTH + " caracteres.");
        }
    }

    static void validateLengths(String name, String email, String password) {
        if (name.length() > MAX_FIELD_LENGTH || email.length() > MAX_FIELD_LENGTH) {
            throw new IllegalArgumentException(
                    "El nombre y el email no pueden superar los " + MAX_FIELD_LENGTH + " caracteres.");
        }
        if (password != null && password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new IllegalArgumentException(
                    "La contraseña no puede superar los " + MAX_PASSWORD_BYTES + " bytes.");
        }
    }
}
