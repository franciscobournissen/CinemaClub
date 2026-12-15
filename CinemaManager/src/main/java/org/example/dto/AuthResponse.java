package org.example.dto;

import org.example.model.Role;

public record AuthResponse(String token, Long userId, String name, String email, Role role) {
}
