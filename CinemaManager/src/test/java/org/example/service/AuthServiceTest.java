package org.example.service;

import org.example.dto.AuthResponse;
import org.example.dto.LoginRequest;
import org.example.dto.RegisterRequest;
import org.example.model.Role;
import org.example.model.User;
import org.example.repository.UserRepository;
import org.example.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AuthServiceTest {

    private UserRepository users;
    private PasswordEncoder encoder;
    private JwtService jwt;
    private AuthService service;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        encoder = new BCryptPasswordEncoder();
        jwt = new JwtService("test-secret-test-secret-test-secret-123456", 60);
        service = new AuthService(users, encoder, jwt);
        when(users.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(10L);
            return u;
        });
    }

    @Test
    void registerCreatesClientWithHashedPassword() {
        when(users.existsByEmail("nuevo@example.com")).thenReturn(false);

        AuthResponse res = service.register(new RegisterRequest("Nuevo", "Nuevo@Example.com ", "secreta1"));

        assertEquals(Role.CLIENT, res.role());
        assertEquals("nuevo@example.com", res.email());
        assertFalse(res.token().isBlank());
        verify(users).save(argThat(u ->
                u.getRole() == Role.CLIENT
                        && !u.getPassword().equals("secreta1")
                        && encoder.matches("secreta1", u.getPassword())));
    }

    @Test
    void registerRejectsDuplicateEmailWithConflict() {
        when(users.existsByEmail("ana@example.com")).thenReturn(true);

        assertThrows(IllegalStateException.class,
                () -> service.register(new RegisterRequest("Ana", "ana@example.com", "secreta1")));
        verify(users, never()).save(any());
    }

    @Test
    void registerRejectsBlankPassword() {
        assertEquals("La contraseña no puede estar en blanco.", assertThrows(IllegalArgumentException.class,
                () -> service.register(new RegisterRequest("Ana", "ana@example.com", "       "))).getMessage());
        verify(users, never()).save(any());
    }

    @Test
    void registerRejectsInvalidInput() {
        assertThrows(IllegalArgumentException.class,
                () -> service.register(new RegisterRequest("Ana", "ana@example.com", "123")));
        assertThrows(IllegalArgumentException.class,
                () -> service.register(new RegisterRequest("Ana", "sin-arroba", "secreta1")));
        assertThrows(IllegalArgumentException.class,
                () -> service.register(new RegisterRequest(" ", "ana@example.com", "secreta1")));
        verify(users, never()).save(any());
    }

    @Test
    void loginReturnsTokenWithRole() {
        User admin = new User("Gerente", "gerente@cineastral.test", encoder.encode("admin1234"));
        admin.setId(1L);
        admin.setRole(Role.ADMIN);
        when(users.findByEmail("gerente@cineastral.test")).thenReturn(Optional.of(admin));

        AuthResponse res = service.login(new LoginRequest("gerente@cineastral.test", "admin1234"));

        assertEquals(Role.ADMIN, res.role());
        assertEquals(Role.ADMIN, jwt.parse(res.token()).orElseThrow().role());
    }

    @Test
    void loginFailsForWrongPasswordAndUnknownEmailWithSameError() {
        User u = new User("Ana", "ana@example.com", encoder.encode("demo1234"));
        when(users.findByEmail("ana@example.com")).thenReturn(Optional.of(u));
        when(users.findByEmail("nadie@example.com")).thenReturn(Optional.empty());

        assertThrows(BadCredentialsException.class,
                () -> service.login(new LoginRequest("ana@example.com", "incorrecta")));
        assertThrows(BadCredentialsException.class,
                () -> service.login(new LoginRequest("nadie@example.com", "demo1234")));
    }

    @Test
    void loginFailsForLegacyPlaintextPassword() {
        User legacy = new User("Old", "old@example.com", "plaintext");
        when(users.findByEmail("old@example.com")).thenReturn(Optional.of(legacy));

        assertThrows(BadCredentialsException.class,
                () -> service.login(new LoginRequest("old@example.com", "plaintext")));
    }

    @Test
    void registerRejectsTooLongFields() {
        String longText = "a".repeat(101);
        assertThrows(IllegalArgumentException.class,
                () -> service.register(new RegisterRequest(longText, "ana@example.com", "secreta1")));
        assertThrows(IllegalArgumentException.class,
                () -> service.register(new RegisterRequest("Ana", longText + "@example.com", "secreta1")));
        // BCrypt only uses the first 72 bytes; refuse longer passwords instead of truncating silently.
        assertThrows(IllegalArgumentException.class,
                () -> service.register(new RegisterRequest("Ana", "ana@example.com", "x".repeat(73))));
        verify(users, never()).save(any());
    }

    @Test
    void registerAndLoginNullRequestAre400() {
        assertEquals("El cuerpo de la solicitud es obligatorio.",
                assertThrows(IllegalArgumentException.class, () -> service.register(null)).getMessage());
        assertEquals("El cuerpo de la solicitud es obligatorio.",
                assertThrows(IllegalArgumentException.class, () -> service.login(null)).getMessage());
    }

    @Test
    void registerRaceOnSaveBecomesConflict() {
        when(users.existsByEmail("race@example.com")).thenReturn(false);
        when(users.save(any(User.class))).thenThrow(new org.springframework.dao.DataIntegrityViolationException("dup"));
        IllegalStateException ex = assertThrows(IllegalStateException.class,
                () -> service.register(new RegisterRequest("Race", "race@example.com", "secreta1")));
        assertEquals("Ya existe una cuenta con ese email.", ex.getMessage());
    }

    @Test
    void loginUnknownEmailStillRunsOneBcryptMatch() {
        PasswordEncoder spy = spy(new BCryptPasswordEncoder());
        AuthService s = new AuthService(users, spy, jwt);
        when(users.findByEmail("nadie@example.com")).thenReturn(Optional.empty());
        BadCredentialsException ex = assertThrows(BadCredentialsException.class,
                () -> s.login(new LoginRequest("nadie@example.com", "whatever1")));
        assertEquals("Email o contraseña incorrectos.", ex.getMessage());
        verify(spy, times(1)).matches(eq("whatever1"), startsWith("$2"));
    }

    @Test
    void loginUnknownEmailWithNullPasswordIsStillBadCredentials() {
        when(users.findByEmail("nadie@example.com")).thenReturn(Optional.empty());
        assertThrows(BadCredentialsException.class,
                () -> service.login(new LoginRequest("nadie@example.com", null)));
    }
}
