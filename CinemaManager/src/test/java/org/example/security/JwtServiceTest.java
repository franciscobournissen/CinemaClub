package org.example.security;

import org.example.model.Role;
import org.example.model.User;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {

    private static final String SECRET = "test-secret-test-secret-test-secret-123456";

    private User user(long id, Role role) {
        User u = new User("Ana", "ana@example.com", "hash");
        u.setId(id);
        u.setRole(role);
        return u;
    }

    @Test
    void roundTripKeepsIdEmailAndRole() {
        JwtService jwt = new JwtService(SECRET, 60);
        String token = jwt.generateToken(user(7L, Role.ADMIN));

        AuthUser parsed = jwt.parse(token).orElseThrow();

        assertEquals(7L, parsed.id());
        assertEquals("ana@example.com", parsed.email());
        assertEquals(Role.ADMIN, parsed.role());
    }

    @Test
    void expiredTokenIsRejected() {
        JwtService jwt = new JwtService(SECRET, -1);
        String token = jwt.generateToken(user(1L, Role.CLIENT));

        assertTrue(jwt.parse(token).isEmpty());
    }

    @Test
    void tokenSignedWithAnotherSecretIsRejected() {
        String token = new JwtService("other-secret-other-secret-other-secret-1", 60)
                .generateToken(user(1L, Role.ADMIN));

        assertTrue(new JwtService(SECRET, 60).parse(token).isEmpty());
    }

    @Test
    void garbageIsRejected() {
        assertTrue(new JwtService(SECRET, 60).parse("not-a-jwt").isEmpty());
    }

    @Test
    void missingOrShortSecretFailsFastWithHelpfulMessage() {
        assertThrows(IllegalStateException.class, () -> new JwtService("short", 60));
        IllegalStateException blank = assertThrows(IllegalStateException.class, () -> new JwtService("", 60));
        assertTrue(blank.getMessage().contains("JWT_SECRET"));
    }
}
