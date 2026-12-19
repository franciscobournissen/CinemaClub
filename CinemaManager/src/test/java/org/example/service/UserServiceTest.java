package org.example.service;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.example.dto.UserCreateRequest;
import org.example.dto.UserUpdateRequest;
import org.example.model.Role;
import org.example.model.User;
import org.example.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class UserServiceTest {

    private UserRepository users;
    private PasswordEncoder encoder;
    private UserService service;
    private ListAppender<ILoggingEvent> logs;
    private Logger logger;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        encoder = new BCryptPasswordEncoder();
        service = new UserService(users, encoder);
        when(users.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getId() == null) u.setId(10L);
            return u;
        });
        logger = (Logger) LoggerFactory.getLogger(UserService.class);
        logger.setLevel(Level.INFO);
        logs = new ListAppender<>();
        logs.start();
        logger.addAppender(logs);
    }

    @AfterEach
    void tearDown() {
        logger.detachAppender(logs);
    }

    private User existing(long id, String email, Role role) {
        User u = new User("Nombre " + id, email, encoder.encode("vieja123"));
        u.setId(id);
        u.setRole(role);
        return u;
    }

    private String allLogs() {
        return logs.list.stream().map(ILoggingEvent::getFormattedMessage).reduce("", (a, b) -> a + "\n" + b);
    }

    // ---- findAll ----

    @Test
    void findAll_delegatesToRepository() {
        User u = existing(1, "a@a.com", Role.CLIENT);
        when(users.findAll()).thenReturn(List.of(u));
        assertEquals(List.of(u), service.findAll());
    }

    // ---- create ----

    @Test
    void create_ok_normalizesAndHashesPassword() {
        User u = service.create(new UserCreateRequest("  Ana  ", "  ANA@Example.COM ", "secreta1", Role.ADMIN), 1L);
        assertEquals("Ana", u.getName());
        assertEquals("ana@example.com", u.getEmail());
        assertEquals(Role.ADMIN, u.getRole());
        assertTrue(u.getPassword().startsWith("$2"));
        assertTrue(encoder.matches("secreta1", u.getPassword()));
        verify(users).save(any(User.class));
    }

    @Test
    void create_nullRoleDefaultsToClient() {
        assertEquals(Role.CLIENT, service.create(new UserCreateRequest("Ana", "a@a.com", "secreta1", null), 1L).getRole());
    }

    @Test
    void create_duplicateEmailIs409AndNothingSaved() {
        when(users.existsByEmailIgnoreCase("ana@example.com")).thenReturn(true);
        IllegalStateException e = assertThrows(IllegalStateException.class,
                () -> service.create(new UserCreateRequest("Ana", "ANA@example.com", "secreta1", null), 1L));
        assertEquals("Ya existe una cuenta con ese email.", e.getMessage());
        verify(users, never()).save(any());
    }

    @Test
    void create_raceOnSaveIsTranslatedTo409() {
        when(users.save(any(User.class))).thenThrow(new DataIntegrityViolationException("dup"));
        IllegalStateException e = assertThrows(IllegalStateException.class,
                () -> service.create(new UserCreateRequest("Ana", "a@a.com", "secreta1", null), 1L));
        assertEquals("Ya existe una cuenta con ese email.", e.getMessage());
    }

    @Test
    void create_validationErrors() {
        assertThrows(IllegalArgumentException.class, () -> service.create(null, 1L));
        assertEquals("El nombre es obligatorio.", assertThrows(IllegalArgumentException.class,
                () -> service.create(new UserCreateRequest("  ", "a@a.com", "secreta1", null), 1L)).getMessage());
        assertEquals("El nombre es obligatorio.", assertThrows(IllegalArgumentException.class,
                () -> service.create(new UserCreateRequest(null, "a@a.com", "secreta1", null), 1L)).getMessage());
        assertEquals("El email no es válido.", assertThrows(IllegalArgumentException.class,
                () -> service.create(new UserCreateRequest("Ana", "sin-arroba", "secreta1", null), 1L)).getMessage());
        assertEquals("El email no es válido.", assertThrows(IllegalArgumentException.class,
                () -> service.create(new UserCreateRequest("Ana", null, "secreta1", null), 1L)).getMessage());
        assertEquals("La contraseña debe tener al menos 6 caracteres.", assertThrows(IllegalArgumentException.class,
                () -> service.create(new UserCreateRequest("Ana", "a@a.com", "12345", null), 1L)).getMessage());
        assertEquals("La contraseña debe tener al menos 6 caracteres.", assertThrows(IllegalArgumentException.class,
                () -> service.create(new UserCreateRequest("Ana", "a@a.com", null, null), 1L)).getMessage());
        verify(users, never()).save(any());
    }

    @Test
    void create_blankPasswordRejected() {
        for (String blank : new String[]{"      ", "\t\t\t\t\t\t\t", ""}) {
            String expected = blank.isEmpty() ? "La contraseña debe tener al menos 6 caracteres."
                    : "La contraseña no puede estar en blanco.";
            assertEquals(expected, assertThrows(IllegalArgumentException.class,
                    () -> service.create(new UserCreateRequest("Ana", "a@a.com", blank, null), 1L)).getMessage());
        }
        verify(users, never()).save(any());
    }

    @Test
    void create_passwordBoundary72BytesOkAnd73Rejected() {
        assertDoesNotThrow(() -> service.create(new UserCreateRequest("Ana", "a@a.com", "a".repeat(72), null), 1L));
        assertEquals("La contraseña no puede superar los 72 bytes.", assertThrows(IllegalArgumentException.class,
                () -> service.create(new UserCreateRequest("Ana", "b@a.com", "a".repeat(73), null), 1L)).getMessage());
        // 37 two-byte chars = 74 bytes but only 37 characters
        assertThrows(IllegalArgumentException.class,
                () -> service.create(new UserCreateRequest("Ana", "c@a.com", "ñ".repeat(37), null), 1L));
    }

    @Test
    void create_longNameOrEmailRejectedAndBoundaryAccepted() {
        String msg = "El nombre y el email no pueden superar los 100 caracteres.";
        assertEquals(msg, assertThrows(IllegalArgumentException.class,
                () -> service.create(new UserCreateRequest("n".repeat(101), "a@a.com", "secreta1", null), 1L)).getMessage());
        String longEmail = "a".repeat(95) + "@a.com"; // 101
        assertEquals(msg, assertThrows(IllegalArgumentException.class,
                () -> service.create(new UserCreateRequest("Ana", longEmail, "secreta1", null), 1L)).getMessage());
        assertDoesNotThrow(() -> service.create(
                new UserCreateRequest("n".repeat(100), "a".repeat(94) + "@a.com", "secreta1", null), 1L));
    }

    // ---- update ----

    @Test
    void update_ok_changesNameEmailRoleAndKeepsPasswordWhenBlank() {
        User u = existing(5, "viejo@a.com", Role.CLIENT);
        String oldHash = u.getPassword();
        when(users.findById(5L)).thenReturn(Optional.of(u));
        for (String blank : new String[]{null, ""}) {
            User r = service.update(5L, new UserUpdateRequest(" Nuevo ", " NUEVO@a.com ", Role.CLIENT, blank), 1L).orElseThrow();
            assertEquals("Nuevo", r.getName());
            assertEquals("nuevo@a.com", r.getEmail());
            assertEquals(oldHash, r.getPassword());
        }
    }

    @Test
    void update_nullRoleKeepsRole() {
        User u = existing(5, "a@a.com", Role.ADMIN);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        assertEquals(Role.ADMIN, service.update(5L, new UserUpdateRequest("X", "a@a.com", null, null), 1L).orElseThrow().getRole());
        verify(users, never()).countByRole(any());
    }

    @Test
    void update_newPasswordIsHashedWithBcrypt() {
        User u = existing(5, "a@a.com", Role.CLIENT);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        User r = service.update(5L, new UserUpdateRequest("X", "a@a.com", null, "nueva1234"), 1L).orElseThrow();
        assertTrue(r.getPassword().startsWith("$2"));
        assertTrue(encoder.matches("nueva1234", r.getPassword()));
        assertFalse(encoder.matches("vieja123", r.getPassword()));
    }

    @Test
    void update_newPasswordValidated() {
        User u = existing(5, "a@a.com", Role.CLIENT);
        String oldHash = u.getPassword();
        when(users.findById(5L)).thenReturn(Optional.of(u));
        assertEquals("La contraseña debe tener al menos 6 caracteres.", assertThrows(IllegalArgumentException.class,
                () -> service.update(5L, new UserUpdateRequest("X", "a@a.com", null, "12345"), 1L)).getMessage());
        assertThrows(IllegalArgumentException.class,
                () -> service.update(5L, new UserUpdateRequest("X", "a@a.com", null, "a".repeat(73)), 1L));
        assertDoesNotThrow(() -> service.update(5L, new UserUpdateRequest("X", "a@a.com", null, "a".repeat(72)), 1L));
        assertNotEquals(oldHash, u.getPassword());
    }

    @Test
    void update_validationFailureLeavesEntityUntouched() {
        User u = existing(5, "a@a.com", Role.CLIENT);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        assertThrows(IllegalArgumentException.class,
                () -> service.update(5L, new UserUpdateRequest("Nuevo", "malformado", null, null), 1L));
        assertThrows(IllegalArgumentException.class, () -> service.update(5L, null, 1L));
        assertEquals("Nombre 5", u.getName());
        assertEquals("a@a.com", u.getEmail());
        verify(users, never()).save(any());
    }

    @Test
    void update_emailTakenByAnotherUserIs409() {
        User u = existing(5, "a@a.com", Role.CLIENT);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        when(users.existsByEmailIgnoreCaseAndIdNot("otro@a.com", 5L)).thenReturn(true);
        IllegalStateException e = assertThrows(IllegalStateException.class,
                () -> service.update(5L, new UserUpdateRequest("X", "OTRO@a.com", null, null), 1L));
        assertEquals("Ya existe una cuenta con ese email.", e.getMessage());
        assertEquals("a@a.com", u.getEmail());
        verify(users, never()).save(any());
    }

    @Test
    void update_emailUniquenessIgnoresSelf() {
        User u = existing(5, "Mixto@a.com", Role.CLIENT);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        when(users.existsByEmailIgnoreCaseAndIdNot(anyString(), eq(6L))).thenReturn(true);
        assertDoesNotThrow(() -> service.update(5L, new UserUpdateRequest("X", "mixto@a.com", null, null), 1L));
        verify(users).existsByEmailIgnoreCaseAndIdNot("mixto@a.com", 5L);
        verify(users, never()).findByEmail(any());
    }

    @Test
    void update_blankPasswordIsRejectedButEmptyOrNullKeepsCurrent() {
        User u = existing(5, "a@a.com", Role.CLIENT);
        String oldHash = u.getPassword();
        when(users.findById(5L)).thenReturn(Optional.of(u));
        for (String blank : new String[]{"   ", "\t\n ", "          "}) {
            assertEquals("La contraseña no puede estar en blanco.", assertThrows(IllegalArgumentException.class,
                    () -> service.update(5L, new UserUpdateRequest("Nuevo", "a@a.com", null, blank), 1L)).getMessage());
        }
        assertEquals(oldHash, u.getPassword());
        assertEquals("Nombre 5", u.getName());
        verify(users, never()).save(any());
    }

    @Test
    void update_duplicateInDifferentCaseOfAnotherUserRejected_ownEmailCaseChangeAccepted() {
        User u = existing(5, "a@a.com", Role.CLIENT);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        when(users.existsByEmailIgnoreCaseAndIdNot("legacy@mixed.com", 5L)).thenReturn(true);
        assertEquals("Ya existe una cuenta con ese email.", assertThrows(IllegalStateException.class,
                () -> service.update(5L, new UserUpdateRequest("X", "Legacy@Mixed.com", null, null), 1L)).getMessage());
        verify(users, never()).save(any());
        assertDoesNotThrow(() -> service.update(5L, new UserUpdateRequest("X", "A@A.com", null, null), 1L));
        verify(users, never()).findByEmail(any());
    }

    @Test
    void update_raceOnSaveIsTranslatedTo409() {
        User u = existing(5, "a@a.com", Role.CLIENT);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        when(users.save(any(User.class))).thenThrow(new DataIntegrityViolationException("dup"));
        assertEquals("Ya existe una cuenta con ese email.", assertThrows(IllegalStateException.class,
                () -> service.update(5L, new UserUpdateRequest("X", "b@a.com", null, null), 1L)).getMessage());
    }

    @Test
    void update_raceDetectedOnFlushIsTranslatedTo409() {
        // update() is transactional: on a managed entity save() does not hit the database, so the unique
        // violation only surfaces on flush. It must still be translated inside update(), not at commit.
        User u = existing(5, "a@a.com", Role.CLIENT);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        when(users.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        doThrow(new DataIntegrityViolationException("dup")).when(users).flush();
        assertEquals("Ya existe una cuenta con ese email.", assertThrows(IllegalStateException.class,
                () -> service.update(5L, new UserUpdateRequest("X", "b@a.com", null, null), 1L)).getMessage());
    }

    @Test
    void update_cannotChangeOwnRole() {
        User u = existing(1, "a@a.com", Role.ADMIN);
        when(users.findById(1L)).thenReturn(Optional.of(u));
        IllegalStateException e = assertThrows(IllegalStateException.class,
                () -> service.update(1L, new UserUpdateRequest("X", "a@a.com", Role.CLIENT, null), 1L));
        assertEquals("No podés cambiar tu propio rol.", e.getMessage());
        assertEquals(Role.ADMIN, u.getRole());
        assertEquals("Nombre 1", u.getName());
        verify(users, never()).save(any());
    }

    @Test
    void update_ownProfileWithSameRoleIsAllowed() {
        User u = existing(1, "a@a.com", Role.ADMIN);
        when(users.findById(1L)).thenReturn(Optional.of(u));
        assertDoesNotThrow(() -> service.update(1L, new UserUpdateRequest("X", "a@a.com", Role.ADMIN, null), 1L));
    }

    @Test
    void update_lastAdminCannotBeDemoted() {
        User u = existing(2, "g@a.com", Role.ADMIN);
        when(users.findById(2L)).thenReturn(Optional.of(u));
        when(users.countByRole(Role.ADMIN)).thenReturn(1L);
        IllegalStateException e = assertThrows(IllegalStateException.class,
                () -> service.update(2L, new UserUpdateRequest("X", "g@a.com", Role.CLIENT, null), 1L));
        assertEquals("No se puede quitar el rol de administrador al último administrador.", e.getMessage());
        assertEquals(Role.ADMIN, u.getRole());
        verify(users, never()).save(any());
    }

    @Test
    void update_nonLastAdminCanBeDemotedAndClientPromoted() {
        User admin = existing(2, "g@a.com", Role.ADMIN);
        when(users.findById(2L)).thenReturn(Optional.of(admin));
        when(users.countByRole(Role.ADMIN)).thenReturn(2L);
        assertEquals(Role.CLIENT, service.update(2L, new UserUpdateRequest("X", "g@a.com", Role.CLIENT, null), 1L).orElseThrow().getRole());

        User client = existing(3, "c@a.com", Role.CLIENT);
        when(users.findById(3L)).thenReturn(Optional.of(client));
        assertEquals(Role.ADMIN, service.update(3L, new UserUpdateRequest("X", "c@a.com", Role.ADMIN, null), 1L).orElseThrow().getRole());
    }

    @Test
    void update_unknownIdIsEmpty() {
        when(users.findById(9L)).thenReturn(Optional.empty());
        assertTrue(service.update(9L, new UserUpdateRequest("X", "a@a.com", null, null), 1L).isEmpty());
        verify(users, never()).save(any());
    }

    // ---- audit log ----

    @Test
    void create_auditLogHasNoPassword() {
        service.create(new UserCreateRequest("Ana", "a@a.com", "secreta1", Role.ADMIN), 1L);
        String l = allLogs();
        assertTrue(l.contains("Admin 1 creó el usuario 10 (a@a.com) con rol ADMIN"), l);
        assertFalse(l.contains("secreta1"));
        assertFalse(l.contains("$2"));
    }

    @Test
    void update_auditLogListsChangedFieldNamesOnly() {
        User u = existing(5, "a@a.com", Role.CLIENT);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        service.update(5L, new UserUpdateRequest("Otro", "b@a.com", Role.ADMIN, "nuevaClave9"), 1L);
        String l = allLogs();
        assertTrue(l.contains("Admin 1 editó el usuario 5: campos cambiados [name, email, role, password]"), l);
        assertFalse(l.contains("nuevaClave9"));
        assertFalse(l.contains("$2"));
        assertFalse(l.contains("vieja123"));
    }

    @Test
    void update_auditLogOnlyChangedFields() {
        User u = existing(5, "a@a.com", Role.CLIENT);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        service.update(5L, new UserUpdateRequest("Nombre 5", "a@a.com", Role.CLIENT, null), 1L);
        assertTrue(allLogs().contains("campos cambiados []"), allLogs());
    }

    // ---- token version ----

    private User saveOf(long id, String email, UserUpdateRequest req) {
        User u = existing(id, email, Role.CLIENT);
        u.setTokenVersion(2);
        when(users.findById(id)).thenReturn(Optional.of(u));
        return service.update(id, req, 1L).orElseThrow();
    }

    @Test
    void update_withNewPasswordBumpsTokenVersionByOne() {
        User saved = saveOf(5, "a@a.com", new UserUpdateRequest("Nombre 5", "a@a.com", null, "nueva123"));
        assertEquals(3, saved.getTokenVersion());
        assertTrue(encoder.matches("nueva123", saved.getPassword()));
    }

    @Test
    void update_withoutPasswordKeepsTokenVersion() {
        User saved = saveOf(5, "a@a.com", new UserUpdateRequest("Otro nombre", "b@b.com", Role.ADMIN, null));
        assertEquals(2, saved.getTokenVersion());
        assertEquals("Otro nombre", saved.getName());
    }

    @Test
    void update_withEmptyNewPasswordKeepsTokenVersion() {
        User saved = saveOf(5, "a@a.com", new UserUpdateRequest("Otro", "a@a.com", null, ""));
        assertEquals(2, saved.getTokenVersion());
        assertTrue(encoder.matches("vieja123", saved.getPassword()));
    }

    @Test
    void update_withInvalidNewPasswordDoesNotBumpNorSave() {
        User u = existing(5, "a@a.com", Role.CLIENT);
        u.setTokenVersion(2);
        when(users.findById(5L)).thenReturn(Optional.of(u));
        assertThrows(IllegalArgumentException.class,
                () -> service.update(5L, new UserUpdateRequest("Nombre 5", "a@a.com", null, "123"), 1L));
        assertEquals(2, u.getTokenVersion());
        verify(users, never()).save(any(User.class));
    }

    @Test
    void create_startsAtTokenVersionZero() {
        User saved = service.create(new UserCreateRequest("Ana", "ana@x.com", "secreta1", null), 1L);
        assertEquals(0, saved.getTokenVersion());
    }

    @Test
    void update_isTransactional() throws Exception {
        var m = UserService.class.getMethod("update", Long.class, UserUpdateRequest.class, Long.class);
        assertNotNull(m.getAnnotation(org.springframework.transaction.annotation.Transactional.class));
    }
}
