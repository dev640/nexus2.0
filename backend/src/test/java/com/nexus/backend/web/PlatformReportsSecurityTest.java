package com.nexus.backend.web;

import com.nexus.backend.dto.PlatformReports.Filters;
import com.nexus.backend.exception.GlobalExceptionHandler;
import com.nexus.backend.service.PlatformReportsService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitConfig(PlatformReportsSecurityTest.Config.class)
class PlatformReportsSecurityTest {
    @Configuration
    @EnableMethodSecurity
    static class Config {
        @Bean PlatformReportsService reports() { return mock(PlatformReportsService.class); }
        @Bean PlatformReportsController controller(PlatformReportsService reports) { return new PlatformReportsController(reports); }
    }

    @Autowired PlatformReportsController controller;
    @Autowired PlatformReportsService reports;
    MockMvc mvc;

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test @WithMockUser(roles = "ADMIN")
    void companyAdminCannotReadAnyReport() throws Exception {
        for (String path : List.of("activities", "audit-logs", "audit-logs/export", "companies/1/statistics",
                "statistics", "accounts/8/role-history")) {
            mvc.perform(get("/api/admin/" + path)).andExpect(status().isForbidden());
        }
    }

    @Test @WithMockUser(roles = "SUPER_ADMIN")
    void platformRoleCanUseFilteredReports() throws Exception {
        mvc.perform(get("/api/admin/audit-logs").param("companyId", "7").param("user", "amy")
            .param("from", "2026-12-01").param("q", "north").param("page", "2")).andExpect(status().isOk());
        verify(reports).events(new Filters(7L,null,"amy","north",LocalDate.of(2026,12,1),null), false, 2, 20);
        mvc.perform(get("/api/admin/activities").param("from", "yesterday")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/audit-logs/export").param("format", "html")).andExpect(status().isBadRequest());
    }
}
