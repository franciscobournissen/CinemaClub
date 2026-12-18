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
    private final LoginAttemptService loginAttempts;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService,
                       LoginAttemptService loginAttempts) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.loginAttempts = loginAttempts;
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

    /**
     * @param clientIp remote address of the caller, used only for brute-force protection
     * @throws org.example.exception.TooManyLoginAttemptsException when the caller exceeded the failed-login
     *         limits; raised before the database or the password are touched
     */
    public AuthResponse login(LoginRequest request, String clientIp) {
        if (request == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        String email = UserRules.normalizeEmail(request.email());
        String password = request.password();
        // Reserves the attempt: it counts as a failure unless the login succeeds or fails for another reason.
        LoginAttemptService.Attempt attempt = loginAttempts.begin(clientIp, email);
        try {
            Optional<User> found = userRepository.findByEmail(email);
            if (found.isEmpty()) {
                // Equalize timing: spend one BCrypt comparison so unknown emails are not distinguishable.
                passwordEncoder.matches(password == null ? "" : password, DUMMY_HASH);
            }
            User user = found
                    .filter(u -> password != null && passwordEncoder.matches(password, u.getPassword()))
                    .orElseThrow(() -> new BadCredentialsException("Email o contraseña incorrectos."));
            AuthResponse response = toResponse(user);
            loginAttempts.succeeded(attempt);
            return response;
        } catch (BadCredentialsException e) {
            throw e; // wrong credentials (known or unknown email): stays counted
        } catch (RuntimeException e) {
            loginAttempts.abandoned(attempt); // not a credentials failure: do not count it
            throw e;
        }
    }

    private AuthResponse toResponse(User user) {
        return new AuthResponse(jwtService.generateToken(user), user.getId(), user.getName(),
                user.getEmail(), user.getRole());
    }

}
