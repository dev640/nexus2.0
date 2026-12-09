package com.nexus.backend.security;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.nexus.backend.config.SecurityConfig;
import com.nexus.backend.config.SupabaseProperties;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.repository.UserRepository;
import com.nexus.backend.service.AdminAccountService;
import com.nexus.backend.service.AuditService;
import com.nexus.backend.service.AvatarService;
import com.nexus.backend.service.CompanyService;
import com.nexus.backend.service.CompanySuspensionService;
import com.nexus.backend.service.EmployeeCodeService;
import com.nexus.backend.service.PasswordChangeService;
import com.nexus.backend.service.SuperAdminService;
import com.nexus.backend.service.SupabaseUserService;
import com.nexus.backend.service.UserService;
import com.nexus.backend.tenant.CurrentTenant;
import com.nexus.backend.web.AuthController;
import com.nexus.backend.web.SuperAdminController;
import com.nexus.backend.web.UserController;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;

/**
 * A SUPER_ADMIN promoted by hand (no company, no employee code) signs in on the
 * normal login route and reaches the operator surface, but no workspace data.
 * Only the repository is replaced, so no database is needed.
 */
@WebMvcTest(controllers = {AuthController.class, UserController.class, SuperAdminController.class})
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtUtil.class, SessionAuthenticator.class,
    CustomUserDetailsService.class, UserService.class, CurrentTenant.class})
@TestPropertySource(properties = "jwt.secret=test-only-secret-that-is-long-enough-for-hs256-signing-0123456789")
class SuperAdminLoginTest {
    @MockitoBean private com.nexus.backend.service.PlatformSessionService previews;

    private static final String EMAIL = "operator@nexus.test";
    private static final String PASSWORD = "Operator-Test-Password-42!";

    @MockitoBean private com.nexus.backend.service.SessionService sessions;
    @Autowired private JwtUtil jwt;
    @Autowired private MockMvc mockMvc;
    @Autowired private PasswordEncoder passwordEncoder;

    @MockitoBean private UserRepository userRepository;
    @MockitoBean private SupabaseTokenVerifier supabaseTokenVerifier;
    @MockitoBean private SupabaseUserService supabaseUserService;
    @MockitoBean private SupabaseProperties supabaseProperties;
    @MockitoBean private AdminAccountService adminAccountService;
    @MockitoBean private AvatarService avatarService;
    @MockitoBean private AuditService auditService;
    @MockitoBean private PasswordChangeService passwordChangeService;
    @MockitoBean private EmployeeCodeService employeeCodeService;
    @MockitoBean private SuperAdminService superAdminService;
    @MockitoBean private CompanySuspensionService suspensionService;
    @MockitoBean private CompanyService companyService;

    @Test
    void operatorWithoutACompanySignsInAndReachesOnlyTheOperatorSurface() throws Exception {
        User operator = new User("Platform Operator", EMAIL,
            passwordEncoder.encode(PASSWORD), UserRole.SUPER_ADMIN);
        operator.setId(8L);
        when(userRepository.findByEmailWithCompany(EMAIL)).thenReturn(Optional.of(operator));
        when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(operator));

        var sid = java.util.UUID.randomUUID();
        when(sessions.start(operator)).thenReturn(new com.nexus.backend.dto.AuthResponse(
            jwt.generateToken(EMAIL, 0, sid), jwt.generateRefreshToken(EMAIL, 0, sid, 0),
            new com.nexus.backend.dto.UserResponse(8L, "Operator", EMAIL, UserRole.SUPER_ADMIN, null, null, null, false)));
        when(sessions.localAccess(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.anyString())).thenReturn(sid);
        String body = mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + EMAIL + "\",\"password\":\"" + PASSWORD + "\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.user.role").value("SUPER_ADMIN"))
            .andReturn().getResponse().getContentAsString();
        String bearer = "Bearer " + JsonPath.<String>read(body, "$.token");

        mockMvc.perform(get("/api/users/me").header("Authorization", bearer))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.role").value("SUPER_ADMIN"));
        mockMvc.perform(get("/api/admin/companies").header("Authorization", bearer))
            .andExpect(status().isOk());
        mockMvc.perform(get("/api/users").header("Authorization", bearer))
            .andExpect(status().isForbidden());
    }
}
