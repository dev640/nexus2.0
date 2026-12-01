package com.nexus.backend.service;

import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.Locale;

/**
 * Creates the first SUPER_ADMIN from {@code SUPERADMIN_EMAIL} and
 * {@code SUPERADMIN_PASSWORD}. Does nothing once one exists, so the variables
 * can be removed after the first start. An existing account is never promoted or
 * overwritten, and the password is never logged.
 */
@Component
public class SuperAdminBootstrap implements ApplicationRunner {

    static final int MIN_PASSWORD_LENGTH = 12;

    private static final Logger log = LoggerFactory.getLogger(SuperAdminBootstrap.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String email;
    private final String password;

    public SuperAdminBootstrap(
        UserRepository userRepository,
        PasswordEncoder passwordEncoder,
        @Value("${SUPERADMIN_EMAIL:}") String email,
        @Value("${SUPERADMIN_PASSWORD:}") String password
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.email = email.trim().toLowerCase(Locale.ROOT);
        this.password = password;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (email.isEmpty() || password.isBlank() || userRepository.existsByRole(UserRole.SUPER_ADMIN)) {
            return;
        }
        if (password.length() < MIN_PASSWORD_LENGTH) {
            log.warn("SUPER_ADMIN not created: SUPERADMIN_PASSWORD needs at least {} characters",
                MIN_PASSWORD_LENGTH);
            return;
        }
        if (userRepository.findFirstByEmailIgnoreCase(email).isPresent()) {
            log.warn("SUPER_ADMIN not created: SUPERADMIN_EMAIL already belongs to an account");
            return;
        }
        userRepository.save(new User("Platform Operator", email,
            passwordEncoder.encode(password), UserRole.SUPER_ADMIN));
        log.info("Created the first SUPER_ADMIN account");
    }
}
