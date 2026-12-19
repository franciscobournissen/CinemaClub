package org.example.service;

import org.example.dto.UserCreateRequest;
import org.example.dto.UserUpdateRequest;
import org.example.model.Role;
import org.example.model.User;
import org.example.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Service
public class UserService {

    private static final Logger log = LoggerFactory.getLogger(UserService.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public UserService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public List<User> findAll() {
        return userRepository.findAll();
    }

    public User create(UserCreateRequest request, Long actorId) {
        if (request == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        String name = UserRules.normalizeName(request.name());
        String email = UserRules.normalizeEmail(request.email());
        String password = request.password();

        UserRules.validateNameAndEmail(name, email);
        UserRules.validatePassword(password);
        UserRules.validateLengths(name, email, password);
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new IllegalStateException(UserRules.DUPLICATE_EMAIL);
        }

        User user = new User(name, email, passwordEncoder.encode(password));
        user.setRole(request.role() == null ? Role.CLIENT : request.role());
        User saved;
        try {
            saved = userRepository.save(user);
        } catch (DataIntegrityViolationException e) {
            throw new IllegalStateException(UserRules.DUPLICATE_EMAIL);
        }
        log.info("Admin {} creó el usuario {} ({}) con rol {}", actorId, saved.getId(), saved.getEmail(), saved.getRole());
        return saved;
    }

    @Transactional
    public Optional<User> update(Long id, UserUpdateRequest request, Long actorId) {
        if (request == null) {
            throw new IllegalArgumentException("El cuerpo de la solicitud es obligatorio.");
        }
        Optional<User> found = userRepository.findById(id);
        if (found.isEmpty()) {
            return Optional.empty();
        }
        User user = found.get();

        String name = UserRules.normalizeName(request.name());
        String email = UserRules.normalizeEmail(request.email());
        String newPassword = request.newPassword();
        boolean changePassword = newPassword != null && !newPassword.isEmpty();

        UserRules.validateNameAndEmail(name, email);
        if (changePassword) {
            UserRules.validatePassword(newPassword);
        }
        UserRules.validateLengths(name, email, changePassword ? newPassword : null);

        Role newRole = request.role() == null ? user.getRole() : request.role();
        boolean roleChanges = newRole != user.getRole();
        if (roleChanges) {
            if (actorId != null && actorId.equals(user.getId())) {
                throw new IllegalStateException("No podés cambiar tu propio rol.");
            }
            if (user.getRole() == Role.ADMIN && userRepository.countByRole(Role.ADMIN) <= 1) {
                throw new IllegalStateException(
                        "No se puede quitar el rol de administrador al último administrador.");
            }
        }
        boolean emailChanges = !email.equals(user.getEmail());
        if (emailChanges) {
            if (userRepository.existsByEmailIgnoreCaseAndIdNot(email, user.getId())) {
                throw new IllegalStateException(UserRules.DUPLICATE_EMAIL);
            }
        }

        List<String> changed = new ArrayList<>();
        if (!name.equals(user.getName())) {
            user.setName(name);
            changed.add("name");
        }
        if (emailChanges) {
            user.setEmail(email);
            changed.add("email");
        }
        if (roleChanges) {
            user.setRole(newRole);
            changed.add("role");
        }
        if (changePassword) {
            user.setPassword(passwordEncoder.encode(newPassword));
            user.setTokenVersion(user.getTokenVersion() + 1); // invalidates every token issued before this change
            changed.add("password");
        }

        User saved;
        try {
            saved = userRepository.save(user);
            // update() is transactional and the entity is managed, so save() alone would defer the unique-email
            // violation to commit time, outside this try. Flush here to translate it into the usual 409.
            userRepository.flush();
        } catch (DataIntegrityViolationException e) {
            throw new IllegalStateException(UserRules.DUPLICATE_EMAIL);
        }
        AuditLog.info(log, "Admin {} editó el usuario {}: campos cambiados {}", actorId, saved.getId(), changed);
        return Optional.of(saved);
    }
}
