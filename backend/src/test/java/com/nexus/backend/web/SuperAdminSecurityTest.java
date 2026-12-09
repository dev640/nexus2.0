package com.nexus.backend.web;

import com.nexus.backend.config.SecurityConfig;
import com.nexus.backend.config.SupabaseProperties;
import com.nexus.backend.dto.CreatedCompanyResponse;
import com.nexus.backend.security.JwtAuthenticationFilter;
import com.nexus.backend.security.JwtUtil;
import com.nexus.backend.security.SupabaseTokenVerifier;
import com.nexus.backend.service.CompanyService;
import com.nexus.backend.service.CompanySuspensionService;
import com.nexus.backend.service.SupabaseUserService;
import com.nexus.backend.service.SuperAdminService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The cross-company surface is SUPER_ADMIN-only, route by route.
 *
 * <p>These endpoints see every company's data, so they are the exact place the
 * workspace rule that protects everyone else is deliberately lifted — and that
 * lift is only safe if the role gate is airtight. The real SecurityConfig is
 * imported so the {@code @PreAuthorize} is exercised as wired, not a copy: an
 * ordinary ADMIN, who manages one company, must be refused every one of them.
 */
@WebMvcTest(controllers = {SuperAdminController.class, OperatorController.class, PlatformDirectoryController.class})
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
class SuperAdminSecurityTest {
    @MockitoBean private com.nexus.backend.service.PlatformSessionService previews;

    @Autowired private MockMvc mockMvc;

    @MockitoBean private com.nexus.backend.security.SessionAuthenticator authenticator;
    @MockitoBean private SupabaseTokenVerifier supabaseTokenVerifier;
    @MockitoBean private SupabaseUserService supabaseUserService;
    @MockitoBean private SupabaseProperties supabaseProperties;
    @MockitoBean private UserDetailsService userDetailsService;
    @MockitoBean private SuperAdminService superAdminService;
    @MockitoBean private com.nexus.backend.service.PlatformDirectoryService directory;
    @MockitoBean private CompanySuspensionService suspensionService;
    @MockitoBean private CompanyService companyService;
    @MockitoBean private com.nexus.backend.service.OperatorService operatorService;

    /** Every route on the controller. */
    private static final String[] ROUTES = {
        "POST /api/admin/companies",
        "GET /api/admin/companies",
        "GET /api/admin/accounts",
        "GET /api/admin/directory/companies",
        "GET /api/admin/directory/accounts",
        "GET /api/admin/directory/summary",
        "POST /api/admin/companies/1/suspend",
        "POST /api/admin/companies/1/resume",
        "GET /api/admin/companies/1",
        "PATCH /api/admin/companies/1",
        "POST /api/admin/companies/1/admins",
        "POST /api/admin/companies/1/admins/2/reissue",
        "GET /api/admin/audit",
        "GET /api/admin/admin-password-resets",
        "POST /api/admin/admin-password-resets/1/resolve",
        "POST /api/admin/admin-password-resets/1/dismiss",
    };

    /** An ADMIN runs one company; letting them see across companies is the bug. */
    @Test
    void adminIsRefusedEveryCrossCompanyRoute() throws Exception {
        for (String route : ROUTES) {
            String[] parts = route.split(" ");
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                    .request(org.springframework.http.HttpMethod.valueOf(parts[0]), parts[1])
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {"name":"X Corp","adminName":"Ada","adminEmail":"ada@x.com","email":"ada@x.com","contactPerson":"Ada","contactEmail":"ops@x.com","contactPhone":"1","country":"India"}
                        """)
                    .with(SecurityMockMvcRequestPostProcessors.user("a@nexus.com").roles("ADMIN")))
                .andExpect(result -> org.junit.jupiter.api.Assertions.assertEquals(
                    403, result.getResponse().getStatus(),
                    route + " -> " + result.getResponse().getStatus()));
        }
    }

    @Test
    void directoryRequiresAnAuthenticatedOperator() throws Exception {
        for (String path : List.of("companies", "accounts", "summary")) {
            String url = "/api/admin/directory/" + path;
            mockMvc.perform(get(url)).andExpect(status().isUnauthorized());
            mockMvc.perform(get(url).with(SecurityMockMvcRequestPostProcessors.user("root").roles("SUPER_ADMIN")))
                .andExpect(status().isOk());
        }
    }

    /** The same routes are reachable for the one role that may cross companies. */
    @Test
    void superAdminIsAllowedEveryCrossCompanyRoute() throws Exception {
        when(superAdminService.listCompanies()).thenReturn(List.of());
        when(superAdminService.listAccounts(null)).thenReturn(List.of());
        when(companyService.create(any())).thenReturn(new CreatedCompanyResponse(
            41L, "X Corp", 42L, "Ada", "ada@x.com",
            com.nexus.backend.domain.user.UserRole.ADMIN, "one-time-password"));

        mockMvc.perform(post("/api/admin/companies")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"name":"X Corp","adminName":"Ada","adminEmail":"ada@x.com","email":"ada@x.com","contactPerson":"Ada","contactEmail":"ops@x.com","contactPhone":"1","country":"India"}
                    """)
                .with(SecurityMockMvcRequestPostProcessors.user("root@nexus.com").roles("SUPER_ADMIN")))
            .andExpect(status().isCreated())
            .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                .header().string("Location", "/api/admin/companies"))
            .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers
                .header().string("Cache-Control", "no-store"));
        mockMvc.perform(get("/api/admin/companies")
                .with(SecurityMockMvcRequestPostProcessors.user("root@nexus.com").roles("SUPER_ADMIN")))
            .andExpect(status().isOk());
        mockMvc.perform(get("/api/admin/accounts")
                .with(SecurityMockMvcRequestPostProcessors.user("root@nexus.com").roles("SUPER_ADMIN")))
            .andExpect(status().isOk());
        mockMvc.perform(post("/api/admin/companies/1/suspend")
                .with(SecurityMockMvcRequestPostProcessors.user("root@nexus.com").roles("SUPER_ADMIN")))
            .andExpect(status().isOk());
        mockMvc.perform(post("/api/admin/companies/1/resume")
                .with(SecurityMockMvcRequestPostProcessors.user("root@nexus.com").roles("SUPER_ADMIN")))
            .andExpect(status().isOk());
    }
}
