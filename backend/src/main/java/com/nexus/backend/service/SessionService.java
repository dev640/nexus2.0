package com.nexus.backend.service;

import com.nexus.backend.domain.user.User;
import com.nexus.backend.dto.AuthResponse;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.security.JwtUtil;
import com.nexus.backend.security.NexusUserPrincipal;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SessionService {
    private final JdbcTemplate db;
    private final JwtUtil jwt;
    private static final String ACTIVE = """
        from auth_sessions s join users u on u.id = s.user_id
        where s.id = ? and s.user_id = ? and s.token_version = u.token_version
          and s.company_id is not distinct from u.company_id
          and s.revoked_at is null and s.expires_at > clock_timestamp()
        """;

    @Transactional
    public AuthResponse start(User user) {
        UUID id = UUID.randomUUID();
        AuthResponse pair = tokens(user, id, 0);
        // Serialize admission against force logout, including a login racing it.
        lockAccount(user.getId(), user.getTokenVersion(), user.getCompanyId());
        db.update("""
            insert into auth_sessions(id, user_id, company_id, token_version, source, expires_at)
            values (?, ?, ?, ?, 'NEXUS', ?)
            """, id, user.getId(), user.getCompanyId(), user.getTokenVersion(), expiry(pair));
        return pair;
    }

    private AuthResponse tokens(User user, UUID id, long seq) {
        return new AuthResponse(jwt.generateToken(user.getEmail(), user.getTokenVersion(), id),
            jwt.generateRefreshToken(user.getEmail(), user.getTokenVersion(), id, seq),
            UserService.mapToResponse(user));
    }

    private Timestamp expiry(AuthResponse pair) {
        return new Timestamp(Math.max(jwt.extractExpiration(pair.token()).getTime(),
            jwt.extractExpiration(pair.refreshToken()).getTime()));
    }

    @Transactional
    public AuthResponse refresh(User user, String token) {
        try {
            if (!jwt.isRefreshToken(token) || !user.getEmail().equals(jwt.extractUsername(token))
                || jwt.extractTokenVersion(token) != user.getTokenVersion()) throw invalidRefresh();
            // Lock the current account before the session, matching company logout.
            // A stale caller snapshot must not renew credentials after a password change.
            lockAccount(user.getId(), user.getTokenVersion(), user.getCompanyId());
            UUID sid = jwt.sessionId(token);
            Long seq = jwt.extractClaim(token, c -> c.get("seq", Long.class));
            if (sid == null) {
                sid = legacy(user.getId(), user.getCompanyId(), user.getTokenVersion(), token);
                seq = 0L;
            }
            if (seq == null || seq < 0 || seq == Long.MAX_VALUE) throw invalidRefresh();
            AuthResponse pair = tokens(user, sid, seq + 1);
            int changed = db.update("""
                update auth_sessions set refresh_seq = refresh_seq + 1, expires_at = ?
                where id = ? and user_id = ? and company_id is not distinct from ?
                  and token_version = ? and source in ('NEXUS','LEGACY') and refresh_seq = ?
                  and revoked_at is null and expires_at > clock_timestamp()
                """, expiry(pair), sid, user.getId(), user.getCompanyId(), user.getTokenVersion(), seq);
            if (changed != 1) throw invalidRefresh();
            return pair;
        } catch (JwtException | IllegalArgumentException e) {
            throw invalidRefresh();
        }
    }

    private static ValidationException invalidRefresh() {
        return new ValidationException("Invalid or expired refresh token");
    }

    /** Called only after signature, type, expiry and account version verification. */
    @Transactional
    public UUID localAccess(NexusUserPrincipal user, String token) {
        if (!jwt.validateToken(token, user.getUsername(), user.getTokenVersion())) return null;
        UUID id = jwt.sessionId(token);
        if (id == null) return legacy(user.getUserId(), user.getCompanyId(), user.getTokenVersion(), token);
        Boolean active = db.queryForObject("select exists(select 1 " + ACTIVE
            + " and s.source in ('NEXUS','LEGACY') and s.token_version = ?)", Boolean.class,
            id, user.getUserId(), user.getTokenVersion());
        return Boolean.TRUE.equals(active) ? id : null;
    }

    // Old pairs carried no device identifier. All credentials for the same account
    // version share one revocable row until the user next signs in.
    private UUID legacy(Long user, Long company, int version, String token) {
        var issued = jwt.extractClaim(token, Claims::getIssuedAt);
        return observe(user, company, version, "LEGACY", new UUID(0, version),
            issued == null ? null : issued.toInstant(), jwt.extractExpiration(token).toInstant());
    }

    @Transactional
    public UUID supabaseAccess(NexusUserPrincipal user, Claims claims) {
        String sid = claims.get("session_id", String.class);
        if (sid == null) throw new JwtException("Missing provider session");
        return observe(user.getUserId(), user.getCompanyId(), user.getTokenVersion(), "SUPABASE",
            UUID.fromString(sid), primaryAuthenticationTime(claims), claims.getExpiration().toInstant());
    }

    private static final Set<String> PRIMARY_METHODS = Set.of("password", "oauth", "otp",
        "magiclink", "sso/saml", "email/signup", "invite", "recovery", "passkey");

    // A refresh token can yield a fresh iat indefinitely. Only evidence of
    // primary authentication can admit an unseen provider session after logout.
    static Instant primaryAuthenticationTime(Claims claims) {
        if (!(claims.get("amr") instanceof List<?> methods)) return null;
        Instant first = null;
        boolean primary = false;
        for (Object value : methods) {
            if (!(value instanceof Map<?, ?> method) || !(method.get("method") instanceof String name)
                || !(method.get("timestamp") instanceof Number seconds)) return null;
            Instant at = Instant.ofEpochSecond(seconds.longValue());
            if (first == null || at.isBefore(first)) first = at;
            primary |= PRIMARY_METHODS.contains(name);
        }
        return primary && first != null && !first.isAfter(Instant.now()) ? first : null;
    }

    private UUID observe(Long user, Long company, int version, String source, UUID externalId,
                         Instant authenticated, Instant expires) {
        Instant cutoff = lockAccount(user, version, company);
        if (cutoff != null && (authenticated == null || !authenticated.isAfter(cutoff))) {
            throw new JwtException("Session ended");
        }
        var ids = db.query("""
            insert into auth_sessions(id, user_id, company_id, token_version, source, external_id, expires_at)
            values (?, ?, ?, ?, ?, ?, ?)
            on conflict (user_id, source, external_id) do update
            set expires_at = greatest(auth_sessions.expires_at, excluded.expires_at)
            where auth_sessions.revoked_at is null and auth_sessions.token_version = excluded.token_version
              and auth_sessions.company_id is not distinct from excluded.company_id
            returning id
            """, (rs, n) -> rs.getObject(1, UUID.class), UUID.randomUUID(), user, company, version,
            source, externalId, Timestamp.from(expires));
        if (ids.isEmpty()) throw new JwtException("Session ended");
        return ids.getFirst();
    }

    private Instant lockAccount(Long id, int version, Long company) {
        return db.query("""
            select sessions_revoked_at from users
            where id = ? and token_version = ? and company_id is not distinct from ? for share
            """, rs -> {
                if (!rs.next()) throw new JwtException("Account changed");
                Timestamp timestamp = rs.getTimestamp(1);
                return timestamp == null ? null : timestamp.toInstant();
            }, id, version, company);
    }

    public boolean socketActive(UUID id, Long user, Long company) {
        return Boolean.TRUE.equals(db.queryForObject("select exists(select 1 " + ACTIVE + """
             and u.company_id = ? and not u.must_change_password and u.role <> 'SUPER_ADMIN'
             and exists (select 1 from companies c where c.id = u.company_id and c.status = 'ACTIVE'))
            """, Boolean.class, id, user, company));
    }
}
