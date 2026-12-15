package org.example.config;

import org.example.model.User;
import org.example.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class LegacyPasswordMigratorTest {

    private final PasswordEncoder encoder = new BCryptPasswordEncoder();

    @Test
    void hashesPlaintextPasswordsKeepingTheSameSecret() {
        UserRepository users = mock(UserRepository.class);
        User legacy = new User("Fran", "fran@email.com", "123456");
        User hashed = new User("Ana", "ana@example.com", encoder.encode("demo1234"));
        String hashedBefore = hashed.getPassword();
        User noPassword = new User("Sin", "sin@example.com", null);
        when(users.findAll()).thenReturn(List.of(legacy, hashed, noPassword));

        new LegacyPasswordMigrator(users, encoder).run(null);

        assertTrue(encoder.matches("123456", legacy.getPassword()), "legacy password is now BCrypt of the same secret");
        assertEquals(hashedBefore, hashed.getPassword(), "already hashed passwords are untouched");
        assertNull(noPassword.getPassword());
        verify(users).save(legacy);
        verify(users, never()).save(hashed);
        verify(users, never()).save(noPassword);
    }

    @Test
    void isIdempotent() {
        UserRepository users = mock(UserRepository.class);
        User u = new User("Fran", "fran@email.com", "123456");
        when(users.findAll()).thenReturn(List.of(u));
        LegacyPasswordMigrator migrator = new LegacyPasswordMigrator(users, encoder);

        migrator.run(null);
        String first = u.getPassword();
        migrator.run(null);

        assertEquals(first, u.getPassword());
        verify(users, times(1)).save(any(User.class));
    }
}
