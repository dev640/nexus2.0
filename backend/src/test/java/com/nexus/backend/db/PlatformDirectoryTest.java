package com.nexus.backend.db;

import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.service.PlatformDirectoryService;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import org.testcontainers.containers.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.*;

class PlatformDirectoryTest {
    private static PostgreSQLContainer<?> postgres;
    private static SingleConnectionDataSource source;
    private static PlatformDirectoryService service;

    @BeforeAll
    static void seed() {
        String url = System.getenv("DIRECTORY_TEST_JDBC_URL");
        if (url == null) {
            postgres = new PostgreSQLContainer<>(DbTestSupport.IMAGE);
            postgres.start();
            source = new SingleConnectionDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword(), true);
        } else {
            source = new SingleConnectionDataSource(url, true);
        }
        var db = new NamedParameterJdbcTemplate(source);
        db.getJdbcOperations().execute("""
            create temp table companies(id bigint primary key, name text, status text, created_at timestamp);
            create temp table users(id bigint, name text, email text, role text, employee_code text,
                must_change_password boolean, company_id bigint, last_login_at timestamptz, last_active_at timestamptz);
            create temp table company_invitations(status text, expires_at timestamptz);
            insert into companies values (1,'ACME_%','ACTIVE',now()),(2,'Acme west','SUSPENDED',now()-interval '31 days');
            insert into users values (3,'Ada','one@test','ADMIN','001',true,1,now(),now()),
                (1,'Ada','two@test','MEMBER',null,false,1,null,null),
                (2,'Operator','ops@test','SUPER_ADMIN',null,false,null,null,null);
            insert into company_invitations values ('PENDING',now()+interval '1 hour'),
                ('PENDING',now()-interval '1 hour'),('REVOKED',now()+interval '1 hour');
            """);
        service = new PlatformDirectoryService(db);
    }

    @AfterAll
    static void close() {
        if (source != null) source.destroy();
        if (postgres != null) postgres.stop();
    }

    @Test
    void companySearchIsLiteralAndEmployeeTotalsIncludeEmptyCompanies() {
        var page = service.companies("  Me_% ", "lastActiveAt", "desc", 0, 20);
        assertThat(page.total()).isOne();
        assertThat(page.items().getFirst().employeeCount()).isEqualTo(2);
        var empty = service.companies("Acme", "employeeCount", "desc", 1, 1);
        assertThat(empty.total()).isEqualTo(2);
        assertThat(empty.items().getFirst().employeeCount()).isZero();
        assertThat(empty.items().getFirst().lastActiveAt()).isNull();
    }

    @Test
    void accountFilterAndTotalsApplyBeforePagingWithStableTies() {
        var page = service.accounts(1L, "ADA", "name", "desc", 1, 1);
        assertThat(page.total()).isEqualTo(2);
        assertThat(page.items().getFirst().id()).isEqualTo(3);
        assertThat(page.items().getFirst().companyName()).isEqualTo("ACME_%");
        assertThat(service.accounts(null, "OPS@", "companyName", "asc", 0, 1).items().getFirst().companyId()).isNull();
        var beyond = service.accounts(null, "", "id", "asc", Integer.MAX_VALUE, 100);
        assertThat(beyond.items()).isEmpty();
        assertThat(beyond.total()).isEqualTo(3);
    }

    @Test
    void summaryIncludesOperatorsAndOnlyLiveInvitations() {
        assertThat(service.summary()).isEqualTo(new PlatformDirectoryService.Summary(2, 1, 1, 1, 3, 1));
    }

    @Test
    void rejectsInvalidSortDirectionFieldAndPageBounds() {
        assertThatThrownBy(() -> service.accounts(null, "", "password", "asc", 0, 1)).isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> service.companies("", "id", "sideways", 0, 1)).isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> service.companies("", "id", "asc", -1, 1)).isInstanceOf(ValidationException.class);
        assertThatThrownBy(() -> service.companies("", "id", "asc", 0, 101)).isInstanceOf(ValidationException.class);
    }
}
