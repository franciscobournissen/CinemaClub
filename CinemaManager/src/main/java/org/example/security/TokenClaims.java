package org.example.security;

import org.example.model.Role;

/** Claims of a verified JWT; tokenVersion is 0 for tokens issued before the "tv" claim existed. */
public record TokenClaims(Long id, String email, Role role, int tokenVersion) {
}
