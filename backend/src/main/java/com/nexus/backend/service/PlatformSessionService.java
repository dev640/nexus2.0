package com.nexus.backend.service;

import com.nexus.backend.domain.audit.AuditAction;
import com.nexus.backend.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Transactional
public class PlatformSessionService {
    private final JdbcTemplate db;
    private final AuditService audit;

    public record SessionRow(UUID id, Long userId, String name, String source, Instant createdAt, Instant expiresAt) {}

    public List<SessionRow> list(long companyId) {
        requireCompany(companyId);
        var rows = db.query("""
            select s.id, u.id, u.name, s.source, s.created_at, s.expires_at
            from auth_sessions s join users u on u.id = s.user_id and u.company_id = s.company_id
            where s.company_id = ? and s.revoked_at is null and s.token_version = u.token_version
              and s.expires_at > clock_timestamp() order by s.created_at desc, s.id
            """, (rs, n) -> new SessionRow(rs.getObject(1, UUID.class), rs.getLong(2), rs.getString(3),
                rs.getString(4), rs.getTimestamp(5).toInstant(), rs.getTimestamp(6).toInstant()), companyId);
        audit.recordForCompany(companyId, AuditAction.COMPANY_SESSIONS_LISTED, "Company", companyId, Map.of());
        return rows;
    }

    public void revoke(long companyId, UUID id) {
        int updated = db.update("""
            update auth_sessions s set revoked_at = coalesce(revoked_at, clock_timestamp())
            from users u where s.id = ? and s.company_id = ? and u.id = s.user_id and u.company_id = s.company_id
            """, id, companyId);
        if (updated == 0) throw new ResourceNotFoundException("Session", "id", id);
        audit.recordForCompany(companyId, AuditAction.SESSION_REVOKED, "Session", id, Map.of());
    }

    public void forceLogout(long companyId) {
        requireCompany(companyId);
        // Locks the same account rows that login and provider admission read FOR SHARE.
        // The cutoff also covers valid legacy/provider credentials never presented here.
        db.update("update users set sessions_revoked_at = clock_timestamp() where company_id = ?", companyId);
        db.update("update auth_sessions set revoked_at = clock_timestamp() where company_id = ? and revoked_at is null",
            companyId);
        db.update("update support_previews set ended_at = clock_timestamp() where company_id = ? and ended_at is null",
            companyId);
        audit.recordForCompany(companyId, AuditAction.COMPANY_LOGOUT, "Company", companyId, Map.of());
    }

    private void requireCompany(long id) {
        if (!Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from companies where id = ?)",
            Boolean.class, id))) throw new ResourceNotFoundException("Company", "id", id);
    }

    public record Preview(UUID id, Instant expiresAt) {}
    public record Perspective(String name, String company, String role, long assignedTasks) {}

    public Preview startPreview(long target, long operator, UUID session) {
        requireOperatorSession(operator, session);
        UUID id = UUID.randomUUID();
        var result = db.query("""
            insert into support_previews(id, target_id, company_id, operator_id, operator_session, expires_at)
            select ?, u.id, u.company_id, ?, ?, clock_timestamp() + interval '10 minutes'
            from users u join companies c on c.id = u.company_id
            where u.id = ? and u.role <> 'SUPER_ADMIN' and c.status = 'ACTIVE' and not u.must_change_password
            for share of u, c returning expires_at
            """, (rs, n) -> new Preview(id, rs.getTimestamp(1).toInstant()), id, operator, session, target);
        if (result.isEmpty()) throw unavailable();
        audit.record(AuditAction.SUPPORT_PREVIEW_STARTED, "User", target, Map.of("previewId", id.toString()));
        return result.getFirst();
    }

    public Perspective perspective(UUID id, long operator, UUID session) {
        requireOperatorSession(operator, session);
        var rows = db.query("""
            select u.id, u.name, c.name, u.role,
              (select count(*) from tasks t where t.company_id = p.company_id and t.assignee_id = p.target_id)
            from support_previews p join users u on u.id = p.target_id and u.company_id = p.company_id
            join companies c on c.id = p.company_id
            where p.id = ? and p.operator_id = ? and p.operator_session = ? and p.ended_at is null
              and p.expires_at > clock_timestamp() and c.status = 'ACTIVE'
              and u.role <> 'SUPER_ADMIN' and not u.must_change_password
            for share of p, u, c
            """, (rs, n) -> Map.entry(rs.getLong(1), new Perspective(rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getLong(5))), id, operator, session);
        if (rows.isEmpty()) throw unavailable();
        audit.record(AuditAction.SUPPORT_PREVIEW_READ, "User", rows.getFirst().getKey(),
            Map.of("previewId", id.toString()));
        return rows.getFirst().getValue();
    }

    public void endPreview(UUID id, long operator, UUID session) {
        requireOperatorSession(operator, session);
        var targets = db.query("""
            update support_previews set ended_at = coalesce(ended_at, clock_timestamp())
            where id = ? and operator_id = ? and operator_session = ? returning target_id
            """, (rs, n) -> rs.getLong(1), id, operator, session);
        if (targets.isEmpty()) throw unavailable();
        audit.record(AuditAction.SUPPORT_PREVIEW_ENDED, "User", targets.getFirst(), Map.of("previewId", id.toString()));
    }

    /** Resolves the target for normal tenant-scoped controllers, while auditing the operator. */
    public com.nexus.backend.security.SupportPreviewPrincipal target(UUID id, long operator, UUID session, String path) {
        requireOperatorSession(operator, session);
        var targets = db.query("""
            select u.id, u.email, u.role, u.company_id, u.token_version
            from support_previews p join users u on u.id = p.target_id and u.company_id = p.company_id
            join companies c on c.id = p.company_id
            where p.id = ? and p.operator_id = ? and p.operator_session = ?
              and p.ended_at is null and p.expires_at > clock_timestamp()
              and c.status = 'ACTIVE' and u.role <> 'SUPER_ADMIN' and not u.must_change_password
            for share of p, u, c
            """, (rs, n) -> new com.nexus.backend.security.SupportPreviewPrincipal(
                rs.getLong(1), rs.getString(2), com.nexus.backend.domain.user.UserRole.valueOf(rs.getString(3)),
                rs.getLong(4), rs.getInt(5)), id, operator, session);
        if (targets.isEmpty()) throw unavailable();
        var target = targets.getFirst();
        audit.recordForCompany(target.getCompanyId(), AuditAction.SUPPORT_PREVIEW_READ, "User", target.getUserId(),
            Map.of("previewId", id.toString(), "path", path));
        return target;
    }

    // Hold the operator and session rows through the read and its audit write.
    // Revocation, expiry, demotion and credential changes all end this authority.
    private void requireOperatorSession(long operator, UUID session) {
        var allowed = db.query("""
            select s.id from auth_sessions s join users u on u.id = s.user_id
            where s.id = ? and u.id = ? and u.role = 'SUPER_ADMIN'
              and u.company_id is null and s.company_id is null and not u.must_change_password
              and s.token_version = u.token_version and s.revoked_at is null
              and s.expires_at > clock_timestamp()
            for share of u, s
            """, (rs, n) -> rs.getObject(1, UUID.class), session, operator);
        if (allowed.isEmpty()) throw unavailable();
    }

    private static ResourceNotFoundException unavailable() {
        return new ResourceNotFoundException("Support preview unavailable");
    }
}
