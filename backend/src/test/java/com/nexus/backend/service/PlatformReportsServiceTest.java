package com.nexus.backend.service;

import com.nexus.backend.dto.PlatformReports.Filters;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.exception.ValidationException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.*;

class PlatformReportsServiceTest {
    static final PostgreSQLContainer<?> PG = new PostgreSQLContainer<>("postgres:16-alpine");
    static final LocalDate TODAY = LocalDate.now();
    static final Filters ALL = new Filters(null, null, null, null, null, null);
    static PlatformReportsService reports;

    @BeforeAll static void fixtures() {
        PG.start();
        var source = new DriverManagerDataSource(PG.getJdbcUrl(), PG.getUsername(), PG.getPassword());
        var db = new JdbcTemplate(source);
        db.execute("create table companies(id bigint primary key, name text, created_at timestamp)");
        db.execute("create table users(id bigint primary key, company_id bigint, role text, created_at timestamp)");
        db.execute("""
            create table audit_log(id bigint primary key, created_at timestamp, action text, actor_user_id bigint,
                actor_email text, company_id bigint, entity_type text, entity_id text, metadata jsonb)
            """);
        db.update("insert into companies values (1, '=North, Inc.', ?), (2, 'South', timestamp '2000-01-01')", TODAY);
        db.update("insert into users values (8, 1, 'ADMIN', ?), (9, 2, 'MEMBER', ?), (10, null, 'SUPER_ADMIN', ?)",
            TODAY, TODAY.minusYears(2), TODAY);
        db.update("""
            insert into audit_log values
              (1, ?, 'COMPANY_SUSPENDED', 10, 'root@example.test', null, 'Company', '1', '{"password":"NEVER_EXPORT"}'),
              (2, ?, 'COMPANY_REINSTATED', 10, 'root@example.test', null, 'Company', '1', '{}'),
              (3, ?, 'USER_ROLE_CHANGED', 10, 'root@example.test', 1, 'User', '8', '{"from":"VIEWER","to":"ADMIN"}'),
              (4, ?, 'LOGIN_FAILED', null, null, 2, 'User', '1', '{}'),
              (5, ?, 'USER_CREATED', 10, 'root@example.test', null, 'User', '3', '{"companyId":1}'),
              (6, ?, 'USER_ROLE_CHANGED', 10, 'root@example.test', 2, 'User', '9', '{"from":"NEVER_EXPORT"}')
            """, TODAY.minusDays(30), TODAY, TODAY, TODAY, TODAY.minusDays(29), TODAY.minusYears(2));
        reports = new PlatformReportsService(source);
    }

    @AfterAll static void stop() { PG.stop(); }

    @Test void filtersDatesAndGlobalTargetsWithStablePagination() {
        var filters = new Filters(1L, null, "ROOT@", "north", TODAY.minusDays(29), TODAY);
        var first = reports.events(filters, false, 0, 1);
        assertThat(first.total()).isEqualTo(3);
        assertThat(first.items().getFirst().id()).isEqualTo(3);
        assertThat(reports.events(filters, false, 1, 1).items().getFirst().id()).isEqualTo(2);
        assertThat(reports.events(new Filters(1L, "company_reinstated", "10", null, TODAY, TODAY), false, 0, 20)
            .items().getFirst().companyId()).isEqualTo(1L);
        assertThat(reports.events(new Filters(null, null, null, "%", null, null), false, 0, 20).total()).isZero();
        assertThat(reports.events(ALL, true, 0, 20).items()).noneMatch(e -> e.action().equals("LOGIN_FAILED"));
        assertThatThrownBy(() -> reports.events(ALL, false, 0, 101)).isInstanceOf(ValidationException.class);
    }

    @Test void chartsFillEveryPeriodAndCountOnlyMatchingEventsAndAccounts() {
        var company = reports.companyStatistics(1);
        assertThat(company.roleBreakdown()).singleElement().satisfies(r -> {
            assertThat(r.role()).isEqualTo("ADMIN");
            assertThat(r.count()).isOne();
        });
        assertThat(company.activityHeatmap()).hasSize(30);
        assertThat(company.activityHeatmap().getFirst().count()).isOne();
        assertThat(company.activityHeatmap().getLast().count()).isEqualTo(2);
        assertThat(company.activityHeatmap().stream().mapToLong(p -> p.count()).sum()).isEqualTo(3);
        assertThat(company.accountGrowth()).hasSize(12);
        assertThat(company.accountGrowth().getLast().count()).isOne();
        assertThat(company.suspensionHistory()).extracting(e -> e.id()).containsExactly(2L, 1L);
        assertThatThrownBy(() -> reports.companyStatistics(900)).isInstanceOf(ResourceNotFoundException.class);

        var platform = reports.platformStatistics();
        assertThat(platform.companyGrowth()).hasSize(12);
        assertThat(platform.companyGrowth().getLast().count()).isOne();
        assertThat(platform.roleBreakdown()).hasSize(3);
        assertThat(platform.suspensionRecovery()).hasSize(12);
        assertThat(platform.suspensionRecovery().stream().mapToLong(p -> p.suspended()).sum()).isOne();
        assertThat(platform.suspensionRecovery().getLast().reinstated()).isOne();
    }

    @Test void exportsUseAllFilteredEventsAndSafeFields() throws Exception {
        var company = new Filters(1L, null, null, null, null, null);
        var out = new ByteArrayOutputStream();
        reports.export(company, "json", out);
        var json = new com.fasterxml.jackson.databind.ObjectMapper().readTree(out.toByteArray());
        assertThat(json.size()).isEqualTo(4);
        assertThat(json.get(0).get("id").asLong()).isEqualTo(3);
        assertThat(json.toString()).doesNotContain("metadata", "NEVER_EXPORT", "LOGIN_FAILED");
        out.reset();
        reports.export(company, "csv", out);
        assertThat(out.toString(StandardCharsets.UTF_8)).contains("\"'=North, Inc.\"")
            .doesNotContain("metadata", "NEVER_EXPORT", "LOGIN_FAILED");
        assertThat(reports.accountRoleHistory(8)).singleElement().satisfies(e -> {
            assertThat(e.fromRole()).isEqualTo("VIEWER");
            assertThat(e.toRole()).isEqualTo("ADMIN");
        });
        assertThat(reports.accountRoleHistory(9).getFirst().fromRole()).isNull();
    }
}
