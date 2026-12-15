package org.example.security;

import org.example.model.Role;

/** Authenticated principal rebuilt from a verified JWT (no database lookup). */
public record AuthUser(Long id, String email, Role role) {

    public boolean isAdmin() {
        return role == Role.ADMIN;
    }
}
