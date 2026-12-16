package org.example.dto;

import org.example.model.Role;

/** Admin request to edit a user. Null/blank {@code newPassword} keeps the current one; null {@code role} keeps the role. */
public record UserUpdateRequest(String name, String email, Role role, String newPassword) {
}
