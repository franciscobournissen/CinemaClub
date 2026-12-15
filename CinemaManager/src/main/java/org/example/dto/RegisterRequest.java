package org.example.dto;

/** Self-registration payload. There is deliberately no role: registered users are always CLIENT. */
public record RegisterRequest(String name, String email, String password) {
}
