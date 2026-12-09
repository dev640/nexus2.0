package com.nexus.backend.repository;

import com.nexus.backend.dto.CompanyInvitation;
import com.nexus.backend.dto.CompanyInvitation.Role;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class CompanyInvitationRepository {
    private final JdbcClient db;
    private static final String LIVE = "status = 'PENDING' AND expires_at > clock_timestamp()";
    private static final String DETAILS = """
        SELECT id, company_id, email, role, invited_by, created_at, expires_at, accepted_at,
               CASE WHEN status = 'PENDING' AND expires_at <= clock_timestamp() THEN 'EXPIRED'
                    ELSE status END AS state
          FROM company_invitations
        """;

    public Optional<Long> create(long companyId, String email, Role role, String operator, String hash) {
        db.sql("""
            UPDATE company_invitations SET status = 'EXPIRED', code_hash = NULL
             WHERE email = ? AND status = 'PENDING' AND expires_at <= clock_timestamp()
            """).params(email).update();
        return db.sql("""
            INSERT INTO company_invitations(company_id, email, role, invited_by, code_hash, status, expires_at)
            VALUES (?, ?, ?, ?, ?, 'PENDING', clock_timestamp() + interval '48 hours')
            ON CONFLICT (email) WHERE status = 'PENDING' DO NOTHING
            RETURNING id
            """).params(companyId, email, role.name(), operator, hash).query(Long.class).optional();
    }

    public CompanyInvitation details(long id) {
        return db.sql(DETAILS + " WHERE id = ?").param(id).query(this::map).single();
    }

    public List<CompanyInvitation> list(int page) {
        return db.sql(DETAILS + " ORDER BY id DESC LIMIT 50 OFFSET ?")
            .param((long) page * 50).query(this::map).list();
    }

    public long pendingCount() {
        return db.sql("SELECT count(*) FROM company_invitations WHERE " + LIVE).query(Long.class).single();
    }

    public boolean deliveryFailed(long id) {
        return db.sql("UPDATE company_invitations SET status = 'DELIVERY_FAILED', code_hash = NULL WHERE id = ? AND status = 'PENDING'")
            .param(id).update() == 1;
    }

    public boolean revoke(long id) {
        return db.sql("UPDATE company_invitations SET status = 'REVOKED', code_hash = NULL WHERE id = ? AND " + LIVE)
            .param(id).update() == 1;
    }

    public Optional<Long> targetCompany(String hash) {
        return db.sql("SELECT company_id FROM company_invitations WHERE code_hash = ? AND " + LIVE)
            .param(hash).query(Long.class).optional();
    }

    public record Claim(long id, String email, Role role) {}

    public Optional<Claim> claim(long companyId, String hash) {
        return db.sql("""
            UPDATE company_invitations SET status = 'ACCEPTED', accepted_at = clock_timestamp(), code_hash = NULL
             WHERE company_id = ? AND code_hash = ? AND
            """ + LIVE + " RETURNING id, email, role")
            .params(companyId, hash)
            .query((rs, row) -> new Claim(rs.getLong("id"), rs.getString("email"), Role.valueOf(rs.getString("role"))))
            .optional();
    }

    private CompanyInvitation map(ResultSet rs, int row) throws SQLException {
        var accepted = rs.getTimestamp("accepted_at");
        return new CompanyInvitation(rs.getLong("id"), rs.getLong("company_id"), rs.getString("email"),
            Role.valueOf(rs.getString("role")), rs.getString("invited_by"), rs.getString("state"),
            rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("expires_at").toInstant(),
            accepted == null ? null : accepted.toInstant());
    }
}
