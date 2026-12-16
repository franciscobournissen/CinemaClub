package org.example.dto;

import org.example.model.Role;

/** Admin request to create a user. {@code role} is optional (defaults to CLIENT). */
public record UserCreateRequest(String name, String email, String password, Role role) {
}
