package com.nexus.backend.service;

import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.dto.AuthResponse;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.security.*;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Date;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Uses the actual V26 migration and PostgreSQL row locks on disposable data. */
class SessionRevocationTest {
    private static final String SECRET = "session-regression-test-secret-012345678901";
    private static PostgreSQLContainer<?> postgres;
    private static JdbcTemplate db;
    private static TransactionTemplate transaction;
    private JwtUtil jwt;
    private SessionService sessions;
    private PlatformSessionService platform;
    private AuditService audit;
    private User member;
    private User operator;

    @BeforeAll
    static void database() throws Exception {
        postgres = new PostgreSQLContainer<>("postgres:16-alpine");
        postgres.start();
        var source = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        db = new JdbcTemplate(source);
        transaction = new TransactionTemplate(new DataSourceTransactionManager(source));
        db.execute("""
            create table companies(id bigint primary key, name text, status text);
            create table users(id bigint primary key, email text, name text, role text, company_id bigint references companies,
                token_version integer not null default 0, must_change_password boolean not null default false);
            create table tasks(id bigint, company_id bigint, assignee_id bigint);
            """);
        db.execute(Files.readString(Path.of("src/main/resources/db/migration/V26__Active_and_support_sessions.sql")));
    }

    @AfterAll
    static void close() {
        if (postgres != null) postgres.stop();
    }

    @BeforeEach
    void setUp() {
        db.execute("truncate support_previews, auth_sessions, tasks, users, companies cascade");
        db.execute("""
            insert into companies values (1,'Alpha','ACTIVE'),(2,'Beta','ACTIVE');
            insert into users(id,email,name,role,company_id) values
              (10,'member@test','Member','MEMBER',1),(20,'other@test','Other','MEMBER',2),
              (30,'operator@test','Operator','SUPER_ADMIN',null),(40,'ops2@test','Other operator','SUPER_ADMIN',null);
            insert into tasks values (1,1,10),(2,2,20);
            """);
        jwt = new JwtUtil();
        ReflectionTestUtils.setField(jwt, "secret", SECRET);
        ReflectionTestUtils.setField(jwt, "expiration", 60000L);
        ReflectionTestUtils.setField(jwt, "refreshExpiration", 120000L);
        sessions = new SessionService(db, jwt);
        audit = mock(AuditService.class);
        platform = new PlatformSessionService(db, audit);
        member = user(10L, "member@test", UserRole.MEMBER, 1L);
        operator = user(30L, "operator@test", UserRole.SUPER_ADMIN, null);
    }

    @Test
    void revokeEndsAccessRefreshAndSocketButPreservesOtherSessions() {
        AuthResponse first = tx(() -> sessions.start(member));
        AuthResponse second = tx(() -> sessions.start(member));
        UUID id = jwt.sessionId(first.token());
        assertThat(sessions.socketActive(id, 10L, 1L)).isTrue();
        tx(() -> { platform.revoke(1, id); return null; });
        assertThat(tx(() -> sessions.localAccess(NexusUserPrincipal.from(member), first.token()))).isNull();
        assertThatThrownBy(() -> tx(() -> sessions.refresh(member, first.refreshToken()))).isInstanceOf(ValidationException.class);
        assertThat(sessions.socketActive(id, 10L, 1L)).isFalse();
        assertThat(tx(() -> sessions.localAccess(NexusUserPrincipal.from(member), second.token()))).isNotNull();
        assertThatThrownBy(() -> tx(() -> { platform.revoke(2, jwt.sessionId(second.token())); return null; }))
            .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void refreshRotatesOnceAndRejectsAccessTokenExpiryAndStaleAccountSnapshot() {
        AuthResponse pair = tx(() -> sessions.start(member));
        assertThatThrownBy(() -> tx(() -> sessions.refresh(member, pair.token()))).isInstanceOf(ValidationException.class);
        AuthResponse rotated = tx(() -> sessions.refresh(member, pair.refreshToken()));
        assertThat(jwt.sessionId(rotated.token())).isEqualTo(jwt.sessionId(pair.token()));
        assertThatThrownBy(() -> tx(() -> sessions.refresh(member, pair.refreshToken()))).isInstanceOf(ValidationException.class);
        db.update("update users set token_version = 1 where id = 10");
        assertThatThrownBy(() -> tx(() -> sessions.refresh(member, rotated.refreshToken()))).isInstanceOf(ValidationException.class);
        db.update("update users set token_version = 0 where id = 10");
        db.update("update auth_sessions set expires_at = now() - interval '1 second'");
        assertThatThrownBy(() -> tx(() -> sessions.refresh(member, rotated.refreshToken()))).isInstanceOf(ValidationException.class);
        assertThat(sessions.socketActive(jwt.sessionId(pair.token()), 10L, 1L)).isFalse();
    }

    @Test
    void legacyPairsShareRevocationAndCannotReturnAfterCompanyLogout() {
        String access = legacy("access");
        String refresh = legacy("refresh");
        UUID id = tx(() -> sessions.localAccess(NexusUserPrincipal.from(member), access));
        AuthResponse rotated = tx(() -> sessions.refresh(member, refresh));
        assertThat(jwt.sessionId(rotated.token())).isEqualTo(id);
        assertThatThrownBy(() -> tx(() -> sessions.refresh(member, refresh))).isInstanceOf(ValidationException.class);
        tx(() -> { platform.revoke(1, id); return null; });
        assertThatThrownBy(() -> tx(() -> sessions.localAccess(NexusUserPrincipal.from(member), access))).isInstanceOf(JwtException.class);
        tx(() -> { platform.forceLogout(1); return null; });
        assertThatThrownBy(() -> tx(() -> sessions.refresh(member, refresh))).isInstanceOf(ValidationException.class);
        assertThat(tx(() -> sessions.start(member))).isNotNull();
    }

    @Test
    void companyLogoutBlocksUnseenProviderSessionsEvenAfterTheirTokensRefresh() {
        var other = user(20L, "other@test", UserRole.MEMBER, 2L);
        var otherPair = tx(() -> sessions.start(other));
        tx(() -> { platform.forceLogout(1); return null; });
        var claims = provider(UUID.randomUUID(), Instant.now().minusSeconds(60));
        assertThatThrownBy(() -> tx(() -> sessions.supabaseAccess(NexusUserPrincipal.from(member), claims))).isInstanceOf(JwtException.class);
        var missing = Jwts.claims().add("session_id", UUID.randomUUID().toString())
            .expiration(Date.from(Instant.now().plusSeconds(120))).build();
        assertThatThrownBy(() -> tx(() -> sessions.supabaseAccess(NexusUserPrincipal.from(member), missing))).isInstanceOf(JwtException.class);
        assertThat(tx(() -> sessions.localAccess(NexusUserPrincipal.from(other), otherPair.token()))).isNotNull();
    }

    @Test
    void providerRevocationTombstoneSurvivesFreshAccessTokens() {
        var external = UUID.randomUUID();
        var claims = provider(external, Instant.now().minusSeconds(60));
        UUID id = tx(() -> sessions.supabaseAccess(NexusUserPrincipal.from(member), claims));
        tx(() -> { platform.revoke(1, id); return null; });
        assertThatThrownBy(() -> tx(() -> sessions.supabaseAccess(NexusUserPrincipal.from(member),
            provider(external, Instant.now())))).isInstanceOf(JwtException.class);
    }

    @Test
    void supportPreviewIsBoundToOperatorAndSessionAndEndsExplicitly() {
        UUID session = jwt.sessionId(tx(() -> sessions.start(operator)).token());
        var preview = tx(() -> platform.startPreview(10, 30, session));
        var target = tx(() -> platform.target(preview.id(), 30, session, "/api/tasks"));
        assertThat(target.getUserId()).isEqualTo(10L);
        assertThat(target.getCompanyId()).isEqualTo(1L);
        assertThat(target.isSuperAdmin()).isFalse();
        UUID secondSession = jwt.sessionId(tx(() -> sessions.start(operator)).token());
        assertThatThrownBy(() -> tx(() -> platform.target(preview.id(), 30, secondSession, "/api/tasks")))
            .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> tx(() -> platform.target(preview.id(), 40, session, "/api/tasks")))
            .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> tx(() -> platform.startPreview(10, 10, session)))
            .isInstanceOf(ResourceNotFoundException.class);
        tx(() -> { platform.endPreview(preview.id(), 30, session); return null; });
        assertThatThrownBy(() -> tx(() -> platform.target(preview.id(), 30, session, "/api/tasks")))
            .isInstanceOf(ResourceNotFoundException.class);
        assertThat(jwt.isRefreshToken(preview.id().toString())).isFalse();
    }

    @Test
    void previewRejectsExpiryOperatorRevocationAndTargetCompanyChanges() {
        UUID session = jwt.sessionId(tx(() -> sessions.start(operator)).token());
        var preview = tx(() -> platform.startPreview(10, 30, session));
        db.update("update support_previews set expires_at = now() - interval '1 second'");
        assertThatThrownBy(() -> tx(() -> platform.perspective(preview.id(), 30, session))).isInstanceOf(ResourceNotFoundException.class);
        var fresh = tx(() -> platform.startPreview(10, 30, session));
        db.update("update users set company_id = 2 where id = 10");
        assertThatThrownBy(() -> tx(() -> platform.target(fresh.id(), 30, session, "/api/tasks"))).isInstanceOf(ResourceNotFoundException.class);
        db.update("update users set company_id = 1 where id = 10");
        db.update("update auth_sessions set revoked_at = now() where id = ?", session);
        assertThatThrownBy(() -> tx(() -> platform.target(fresh.id(), 30, session, "/api/tasks"))).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void auditFailureRollsBackRevocation() {
        var pair = tx(() -> sessions.start(member));
        doThrow(new IllegalStateException("audit unavailable")).when(audit)
            .recordForCompany(anyLong(), any(), anyString(), any(), anyMap());
        assertThatThrownBy(() -> tx(() -> { platform.revoke(1, jwt.sessionId(pair.token())); return null; }))
            .isInstanceOf(IllegalStateException.class);
        assertThat(sessions.socketActive(jwt.sessionId(pair.token()), 10L, 1L)).isTrue();
    }

    private String legacy(String type) {
        return Jwts.builder().subject(member.getEmail()).claim("type", type)
            .issuedAt(Date.from(Instant.now().minusSeconds(60))).expiration(Date.from(Instant.now().plusSeconds(120)))
            .signWith(Keys.hmacShaKeyFor(SECRET.getBytes())).compact();
    }

    private io.jsonwebtoken.Claims provider(UUID id, Instant at) {
        return Jwts.claims().add("session_id", id.toString())
            .add("amr", java.util.List.of(Map.of("method", "password", "timestamp", at.getEpochSecond())))
            .issuedAt(new Date()).expiration(Date.from(Instant.now().plusSeconds(120))).build();
    }

    private User user(Long id, String email, UserRole role, Long company) {
        User user = new User("Test", email, "unused", role);
        user.setId(id);
        user.setCompanyId(company);
        return user;
    }

    private <T> T tx(Supplier<T> operation) {
        return transaction.execute(status -> operation.get());
    }
}
