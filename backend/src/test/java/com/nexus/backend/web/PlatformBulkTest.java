package com.nexus.backend.web;

import com.nexus.backend.service.CompanySocketCloser;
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

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@SpringBootTest(properties = "spring.data.redis.port=1")
@AutoConfigureMockMvc
class PlatformBulkTest {
    static final PostgreSQLContainer<?> DB = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void disposableDatabase(DynamicPropertyRegistry properties) {
        DB.start();
        properties.add("spring.datasource.url", DB::getJdbcUrl);
        properties.add("spring.datasource.username", DB::getUsername);
        properties.add("spring.datasource.password", DB::getPassword);
        properties.add("jwt.secret", () -> "disposable-bulk-test-secret-0123456789");
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @MockitoBean CompanySocketCloser sockets;
    @MockitoBean org.springframework.data.redis.core.StringRedisTemplate redis;

    int request(String route, String body, String role) throws Exception {
        return mvc.perform(post("/api/admin/bulk/" + route)
            .with(user("operator@example.test").roles(role))
            .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn().getResponse().getStatus();
    }

    int run(String route, String body) throws Exception { return request(route, body, "SUPER_ADMIN"); }

    long company() {
        return db.queryForObject("insert into companies(name) values (?) returning id",
            Long.class, "Bulk fixture " + UUID.randomUUID());
    }

    long account(long companyId, String role) {
        String unique = UUID.randomUUID().toString();
        return db.queryForObject("""
            insert into users(name,email,employee_code,role,company_id) values ('Fixture',?,?,?,?) returning id
            """, Long.class, unique + "@example.test", unique.substring(0, 12), role, companyId);
    }

    long count(String sql, Object... args) { return db.queryForObject(sql, Long.class, args); }

    String change(long user, long company, String role) {
        return "{\"accountId\":%d,\"companyId\":%d,\"role\":\"%s\"}".formatted(user, company, role);
    }

    int roles(String... changes) throws Exception {
        return run("accounts/roles", "{\"changes\":[" + String.join(",", changes) + "]}");
    }

    @Test
    void onlyOperatorsMayCallAnyBulkEndpoint() throws Exception {
        for (String route : List.of("companies/suspend", "companies/resume", "accounts/roles", "companies/delete")) {
            assertThat(request(route, "{}", "ADMIN")).as(route).isEqualTo(403);
        }
    }

    @Test
    void suspensionIsAtomicAndIdempotent() throws Exception {
        long a = company(), b = company();
        String ids = "{\"companyIds\":[%d,%d]}".formatted(b, a);
        assertThat(run("companies/suspend", "{\"companyIds\":[%d,9223372036854775807]}".formatted(a))).isEqualTo(404);
        assertThat(run("companies/suspend", "{\"companyIds\":[%d,%d]}".formatted(a, a))).isEqualTo(400);
        assertThat(count("select count(*) from companies where id=? and status='ACTIVE'", a)).isOne();
        verifyNoInteractions(sockets);
        assertThat(run("companies/suspend", ids)).isEqualTo(204);
        assertThat(run("companies/suspend", ids)).isEqualTo(204);
        verify(sockets).closeCompany(a);
        verify(sockets).closeCompany(b);
        assertThat(run("companies/resume", ids)).isEqualTo(204);
        assertThat(count("select count(*) from audit_log where company_id in (?,?)", a, b)).isEqualTo(4);
        assertThat(count("select count(*) from companies where id in (?,?) and status='ACTIVE'", a, b)).isEqualTo(2);
    }

    @Test
    void checksCompanyMembershipAndFinalAdminCountsAndRollsBackEarlierChanges() throws Exception {
        long a = company(), b = company();
        long admin = account(a, "ADMIN"), member = account(a, "MEMBER"), last = account(b, "ADMIN");
        assertThat(roles(change(member, a, "SUPER_ADMIN"))).isEqualTo(400);
        long operator = db.queryForObject("""
            insert into users(name,email,role) values ('Fixture','bulk-root@example.test','SUPER_ADMIN') returning id
            """, Long.class);
        assertThat(roles(change(operator, a, "MEMBER"))).isEqualTo(404);
        assertThat(roles(change(last, a, "VIEWER"))).isEqualTo(404);
        assertThat(roles(change(member, a, "ADMIN"), change(last, b, "VIEWER"))).isEqualTo(400);
        assertThat(count("select count(*) from users where id=? and role='MEMBER'", member)).isOne();
        assertThat(count("select count(*) from audit_log where company_id in (?,?)", a, b)).isZero();
        assertThat(roles(change(admin, a, "VIEWER"), change(member, a, "ADMIN"))).isEqualTo(204);
        assertThat(count("select count(*) from users where id=? and role='ADMIN'", member)).isOne();
        assertThat(count("select count(*) from audit_log where company_id=? and actor_email=? and action='USER_ROLE_CHANGED'",
            a, "operator@example.test")).isEqualTo(2);
    }

    @Test
    void competingDemotionsLeaveOneAdmin() throws Exception {
        long id = company(), first = account(id, "ADMIN"), second = account(id, "ADMIN");
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var one = pool.submit(() -> { start.await(); return roles(change(first, id, "MEMBER")); });
            var two = pool.submit(() -> { start.await(); return roles(change(second, id, "MEMBER")); });
            start.countDown();
            assertThat(List.of(one.get(15, TimeUnit.SECONDS), two.get(15, TimeUnit.SECONDS)))
                .containsExactlyInAnyOrder(204, 400);
        }
        assertThat(count("select count(*) from users where company_id=? and role='ADMIN'", id)).isOne();
    }

    @Test
    void deletionRequiresExactConfirmationAndKeepsHistoricalCompanyIdentity() throws Exception {
        long a = company(), b = company(), other = company();
        account(a, "ADMIN");
        account(b, "ADMIN");
        long untouched = account(other, "ADMIN");
        long project = db.queryForObject("insert into projects(name,company_id) values ('Sample',?) returning id", Long.class, a);
        long task = db.queryForObject("insert into tasks(title,project_id,company_id) values ('Sample',?,?) returning id",
            Long.class, project, a);
        db.update("insert into task_labels(task_id,label) values (?,'sample')", task);
        db.update("insert into audit_log(company_id,action) values (?,'USER_CREATED')", a);
        String nameA = db.queryForObject("select name from companies where id=?", String.class, a);
        String nameB = db.queryForObject("select name from companies where id=?", String.class, b);
        String request = "{\"companyIds\":[%d,%d],\"confirmation\":\"%s\"}";
        assertThat(run("companies/delete", request.formatted(b, a, "DELETE " + a))).isEqualTo(400);
        assertThat(run("companies/delete", request.formatted(b, a, "DELETE " + nameB + ", " + nameA))).isEqualTo(400);
        assertThat(count("select count(*) from companies where id in (?,?)", a, b)).isEqualTo(2);
        assertThat(run("companies/delete", request.formatted(b, a, "DELETE " + nameA + ", " + nameB))).isEqualTo(204);
        assertThat(count("select count(*) from companies where id in (?,?)", a, b)).isZero();
        assertThat(count("select count(*) from users where company_id in (?,?)", a, b)).isZero();
        assertThat(count("select count(*) from task_labels where task_id=?", task)).isZero();
        assertThat(count("select count(*) from users where id=? and company_id=?", untouched, other)).isOne();
        assertThat(count("select count(*) from audit_log where company_id=? and action='USER_CREATED'", a)).isOne();
        assertThat(count("select count(*) from audit_log where company_id in (?,?) and action='COMPANY_DELETED'", a, b)).isEqualTo(2);
    }

    @Test
    void deletionIsLimitedToTenCompaniesPerRequest() throws Exception {
        StringBuilder ids = new StringBuilder();
        for (int index = 0; index < 11; index++) {
            if (index > 0) ids.append(',');
            ids.append(company());
        }
        String body = "{\"companyIds\":[" + ids + "],\"confirmation\":\"DELETE nothing\"}";
        assertThat(run("companies/delete", body)).isEqualTo(400);
    }
}
