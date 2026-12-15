package org.example.config;

import org.example.model.User;
import org.example.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * Before authentication existed, passwords were stored in plain text. On startup, any
 * password that is not yet a BCrypt hash is hashed in place (same secret, so existing
 * users can still log in). Already hashed passwords are never touched.
 */
@Component
public class LegacyPasswordMigrator implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(LegacyPasswordMigrator.class);
    private static final String BCRYPT_PREFIX = "$2";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public LegacyPasswordMigrator(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(ApplicationArguments args) {
        int migrated = 0;
        for (User user : userRepository.findAll()) {
            String password = user.getPassword();
            if (password != null && !password.startsWith(BCRYPT_PREFIX)) {
                user.setPassword(passwordEncoder.encode(password));
                userRepository.save(user);
                migrated++;
            }
        }
        if (migrated > 0) {
            log.info("Se hashearon con BCrypt {} password(s) que estaban en texto plano.", migrated);
        }
    }
}
