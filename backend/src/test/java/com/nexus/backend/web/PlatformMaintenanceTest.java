package com.nexus.backend.web;

import com.nexus.backend.service.PlatformSettingsService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "jwt.secret=maintenance-test-secret-0123456789abcdef",
    "nexus.supabase.url=", "nexus.supabase.service-role-key="
})
@AutoConfigureMockMvc
class PlatformMaintenanceTest {
    private static final PostgreSQLContainer<?> DB = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        DB.start();
        properties.add("spring.datasource.url", DB::getJdbcUrl);
        properties.add("spring.datasource.username", DB::getUsername);
        properties.add("spring.datasource.password", DB::getPassword);
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired PlatformSettingsService settings;
    @MockitoBean org.springframework.data.redis.core.StringRedisTemplate redis;

    @AfterEach
    void restore() {
        db.update("update platform_settings set mode='OFF', starts_at=null, ends_at=null");
    }

    @Test
    void operatorCanPauseWritesAndRecoverWhileTenantCannotChangePolicy() throws Exception {
        mvc.perform(get("/api/admin/settings")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/admin/settings").with(user("tenant").roles("ADMIN")))
            .andExpect(status().isForbidden());
        long revision = settings.current().revision();
        update(revision, "IMMEDIATE", null, null).andExpect(status().isOk());
        mvc.perform(post("/api/tasks").with(user("tenant").roles("ADMIN"))
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isServiceUnavailable())
            .andExpect(jsonPath("$.code").value("MAINTENANCE_MODE"));
        mvc.perform(get("/api/health")).andExpect(status().isOk());
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest());
        update(revision + 1, "OFF", null, null).andExpect(status().isOk());
        assertThat(settings.current().activeAt(Instant.now())).isFalse();
        assertThat(db.queryForObject("select count(*) from audit_log where action='PLATFORM_SETTINGS_UPDATED'", Long.class))
            .isGreaterThanOrEqualTo(2L);
    }

    @Test
    void schedulingUsesExactBoundariesAndRejectsStaleOrInvalidChanges() throws Exception {
        long revision = settings.current().revision();
        String start = "2030-01-01T10:00:00Z";
        String end = "2030-01-01T11:00:00Z";
        update(revision, "SCHEDULED", start, end).andExpect(status().isOk());
        var saved = settings.current();
        assertThat(saved.activeAt(Instant.parse(start).minusMillis(1))).isFalse();
        assertThat(saved.activeAt(Instant.parse(start))).isTrue();
        assertThat(saved.activeAt(Instant.parse(end))).isFalse();
        update(revision, "OFF", null, null).andExpect(status().isConflict());
        update(revision + 1, "SCHEDULED", end, start).andExpect(status().isBadRequest());
        assertThat(settings.current()).isEqualTo(saved);
    }

    private org.springframework.test.web.servlet.ResultActions update(long revision, String mode, String start, String end)
            throws Exception {
        String body = "{\"revision\":" + revision + ",\"mode\":\"" + mode
            + "\",\"message\":\"Scheduled maintenance\",\"startsAt\":" + quote(start) + ",\"endsAt\":" + quote(end) + "}";
        return mvc.perform(put("/api/admin/settings").with(user("operator").roles("SUPER_ADMIN"))
            .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static String quote(String value) {
        return value == null ? "null" : "\"" + value + "\"";
    }
}
