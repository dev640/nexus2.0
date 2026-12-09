package com.nexus.backend.security;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nexus.backend.config.SecurityConfig;
import com.nexus.backend.config.SupabaseProperties;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.repository.UserRepository;
import com.nexus.backend.service.AdminAccountService;
import com.nexus.backend.service.AuditService;
import com.nexus.backend.service.AvatarService;
import com.nexus.backend.service.PasswordChangeService;
import com.nexus.backend.service.SupabaseUserService;
import com.nexus.backend.service.UserService;
import com.nexus.backend.tenant.CurrentTenant;
import com.nexus.backend.web.UserController;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** A company admin cannot mint an operator or leave the company without an admin. */
@WebMvcTest(controllers = UserController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
class RoleChangeGuardTest {
    @MockitoBean private com.nexus.backend.service.PlatformSessionService previews;

    @Autowired private MockMvc mockMvc;

    @MockitoBean private com.nexus.backend.security.SessionAuthenticator authenticator;
    @MockitoBean private SupabaseTokenVerifier supabaseTokenVerifier;
    @MockitoBean private SupabaseUserService supabaseUserService;
    @MockitoBean private SupabaseProperties supabaseProperties;
    @MockitoBean private UserDetailsService userDetailsService;
    @MockitoBean private AdminAccountService adminAccountService;
    @MockitoBean private UserRepository userRepository;
    @MockitoBean private UserService userService;
    @MockitoBean private AvatarService avatarService;
    @MockitoBean private AuditService auditService;
    @MockitoBean private PasswordChangeService passwordChangeService;
    @MockitoBean private CurrentTenant currentTenant;

    private ResultActions change(UserRole from, String to, long admins) throws Exception {
        User user = new User("Ada", "ada@nexus.test", "x", from);
        user.setId(9L);
        when(currentTenant.require()).thenReturn(1L);
        when(userRepository.findByIdAndCompanyId(9L, 1L)).thenReturn(Optional.of(user));
        when(userRepository.countByRoleAndCompanyId(UserRole.ADMIN, 1L)).thenReturn(admins);
        when(userRepository.save(any(User.class))).thenAnswer(call -> call.getArgument(0));
        return mockMvc.perform(patch("/api/users/9/role")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"role\":\"" + to + "\"}")
            .with(SecurityMockMvcRequestPostProcessors.user("admin@nexus.test").roles("ADMIN")));
    }

    @Test
    void refusesPromotionToSuperAdmin() throws Exception {
        change(UserRole.MEMBER, "SUPER_ADMIN", 2).andExpect(status().isBadRequest());
        verify(userRepository, never()).save(any());
    }

    @Test
    void refusesDemotingTheLastAdmin() throws Exception {
        change(UserRole.ADMIN, "MEMBER", 1).andExpect(status().isBadRequest());
        verify(userRepository, never()).save(any());
    }

    @Test
    void allowsDemotingAnAdminWhenAnotherRemains() throws Exception {
        change(UserRole.ADMIN, "MEMBER", 2).andExpect(status().isOk());
    }
}
