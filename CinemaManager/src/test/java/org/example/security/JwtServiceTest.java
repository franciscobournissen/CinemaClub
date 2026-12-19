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
    void tokenCarriesTheUsersCurrentTokenVersionInTvClaim() {
        JwtService jwt = new JwtService(SECRET, 60);
        User u = user(7L, Role.CLIENT);
        u.setTokenVersion(3);

        String token = jwt.generateToken(u);

        assertEquals(3, jwt.parseClaims(token).orElseThrow().tokenVersion());
        String payload = new String(java.util.Base64.getUrlDecoder().decode(token.split("\\.")[1]));
        assertTrue(payload.contains("\"tv\":3"), payload);
    }

    @Test
    void newUserTokenHasVersionZero() {
        JwtService jwt = new JwtService(SECRET, 60);
        TokenClaims claims = jwt.parseClaims(jwt.generateToken(user(7L, Role.CLIENT))).orElseThrow();
        assertEquals(0, claims.tokenVersion());
        assertEquals(7L, claims.id());
        assertEquals("ana@example.com", claims.email());
        assertEquals(Role.CLIENT, claims.role());
    }

    @Test
    void tokenWithoutTvClaimIsTreatedAsVersionZero() {
        JwtService jwt = new JwtService(SECRET, 60);
        String legacy = io.jsonwebtoken.Jwts.builder()
                .subject("7")
                .claim("email", "ana@example.com")
                .claim("role", "CLIENT")
                .issuedAt(new java.util.Date())
                .expiration(new java.util.Date(System.currentTimeMillis() + 60_000))
                .signWith(io.jsonwebtoken.security.Keys.hmacShaKeyFor(
                        SECRET.getBytes(java.nio.charset.StandardCharsets.UTF_8)))
                .compact();

        assertEquals(0, jwt.parseClaims(legacy).orElseThrow().tokenVersion());
        assertEquals(7L, jwt.parse(legacy).orElseThrow().id());
    }

    @Test
    void parseClaimsRejectsGarbageAndExpired() {
        assertTrue(new JwtService(SECRET, 60).parseClaims("not-a-jwt").isEmpty());
        JwtService expired = new JwtService(SECRET, -1);
        assertTrue(expired.parseClaims(expired.generateToken(user(1L, Role.CLIENT))).isEmpty());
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
