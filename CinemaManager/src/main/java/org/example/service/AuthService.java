package org.example.service;

import org.example.dto.AuthResponse;
import org.example.dto.LoginRequest;
import org.example.dto.RegisterRequest;
import org.example.model.Role;
import org.example.model.User;
import org.example.repository.UserRepository;
import org.example.security.JwtService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.util.Optional;

@Service
public class AuthService {

    static final int MIN_PASSWORD_LENGTH = 6;
    static final int MAX_PASSWORD_BYTES = 72; // BCrypt ignores anything beyond 72 bytes
    static final int MAX_FIELD_LENGTH = 100;  // matches the users.name / users.email columns

    /** Precomputed BCrypt (cost 10) hash of a throwaway string, used only to equalize login timing. */
    private static final String DUMMY_HASH = "$2y$10$4F3RMqctxPfD5RpTTMOU1uRBo05Pc7YMkOnytauFddKEKGVzDuzjS";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    public AuthResponse register(RegisterRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        String name = request.name() == null ? "" : request.name().trim();
        String email = normalizeEmail(request.email());
        String password = request.password();

        if (name.isEmpty()) {
            throw new IllegalArgumentException("El nombre es obligatorio.");
        }
        if (!email.contains("@") || email.startsWith("@") || email.endsWith("@")) {
            throw new IllegalArgumentException("El email no es válido.");
        }
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalArgumentException(
                    "La contraseña debe tener al menos " + MIN_PASSWORD_LENGTH + " caracteres.");
        }
        if (name.length() > MAX_FIELD_LENGTH || email.length() > MAX_FIELD_LENGTH) {
            throw new IllegalArgumentException(
                    "El nombre y el email no pueden superar los " + MAX_FIELD_LENGTH + " caracteres.");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new IllegalArgumentException(
                    "La contraseña no puede superar los " + MAX_PASSWORD_BYTES + " bytes.");
        }
        if (userRepository.existsByEmail(email)) {
            throw new IllegalStateException("Ya existe una cuenta con ese email.");
        }

        User user = new User(name, email, passwordEncoder.encode(password));
        user.setRole(Role.CLIENT);
        try {
            return toResponse(userRepository.save(user));
        } catch (DataIntegrityViolationException e) {
            // Concurrent registration of the same email passed the existsByEmail pre-check.
            throw new IllegalStateException("Ya existe una cuenta con ese email.");
        }
    }

    public AuthResponse login(LoginRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        String email = normalizeEmail(request.email());
        String password = request.password();
        Optional<User> found = userRepository.findByEmail(email);
        if (found.isEmpty()) {
            // Equalize timing: spend one BCrypt comparison so unknown emails are not distinguishable.
            passwordEncoder.matches(password == null ? "" : password, DUMMY_HASH);
        }
        User user = found
                .filter(u -> password != null && passwordEncoder.matches(password, u.getPassword()))
                .orElseThrow(() -> new BadCredentialsException("Email o contraseña incorrectos."));
        return toResponse(user);
    }

    private AuthResponse toResponse(User user) {
        return new AuthResponse(jwtService.generateToken(user), user.getId(), user.getName(),
                user.getEmail(), user.getRole());
    }

    private String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase();
    }
}
