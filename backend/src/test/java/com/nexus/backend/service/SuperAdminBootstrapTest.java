package com.nexus.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.repository.UserRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class SuperAdminBootstrapTest {

    private static final String PASSWORD = "Test-Operator-Password-1";

    private final UserRepository users = mock(UserRepository.class);
    private final PasswordEncoder encoder = new BCryptPasswordEncoder();

    private void run(String email, String password) {
        new SuperAdminBootstrap(users, encoder, email, password).run(null);
    }

    @Test
    void createsACompanylessOperatorWithAHashedPassword() {
        run(" Root@Nexus.test ", PASSWORD);

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(users).save(saved.capture());
        assertThat(saved.getValue().getEmail()).isEqualTo("root@nexus.test");
        assertThat(saved.getValue().getRole()).isEqualTo(UserRole.SUPER_ADMIN);
        assertThat(saved.getValue().getCompanyId()).isNull();
        assertThat(encoder.matches(PASSWORD, saved.getValue().getPassword())).isTrue();
    }

    @Test
    void doesNothingWhenUnconfiguredOrTooWeak() {
        run("", PASSWORD);
        run("root@nexus.test", "");
        run("root@nexus.test", "short");

        verify(users, never()).save(any());
    }

    @Test
    void doesNothingWhenAnOperatorAlreadyExists() {
        when(users.existsByRole(UserRole.SUPER_ADMIN)).thenReturn(true);

        run("root@nexus.test", PASSWORD);

        verify(users, never()).save(any());
    }

    @Test
    void neverTakesOverAnExistingAccount() {
        when(users.findFirstByEmailIgnoreCase("ada@nexus.test")).thenReturn(Optional.of(new User()));

        run("ada@nexus.test", PASSWORD);

        verify(users, never()).save(any());
    }
}
