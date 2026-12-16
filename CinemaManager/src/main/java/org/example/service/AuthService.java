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

import java.util.Optional;

@Service
public class AuthService {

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
        String name = UserRules.normalizeName(request.name());
        String email = UserRules.normalizeEmail(request.email());
        String password = request.password();

        UserRules.validateNameAndEmail(name, email);
        UserRules.validatePassword(password);
        UserRules.validateLengths(name, email, password);
        if (userRepository.existsByEmail(email)) {
            throw new IllegalStateException(UserRules.DUPLICATE_EMAIL);
        }

        User user = new User(name, email, passwordEncoder.encode(password));
        user.setRole(Role.CLIENT);
        try {
            return toResponse(userRepository.save(user));
        } catch (DataIntegrityViolationException e) {
            // Concurrent registration of the same email passed the existsByEmail pre-check.
            throw new IllegalStateException(UserRules.DUPLICATE_EMAIL);
        }
    }

    public AuthResponse login(LoginRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        String email = UserRules.normalizeEmail(request.email());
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

}
