package com.nexus.backend.service;

import com.nexus.backend.domain.audit.AuditAction;
import com.nexus.backend.exception.ValidationException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class PlatformSettingsService {
    public enum Mode { OFF, IMMEDIATE, SCHEDULED }

    public record Settings(Long revision, Mode mode, Instant startsAt, Instant endsAt, String message) {
        public boolean activeAt(Instant now) {
            return mode == Mode.IMMEDIATE || (mode == Mode.SCHEDULED &&
                !now.isBefore(startsAt) && now.isBefore(endsAt));
        }

        void validate() {
            if (revision == null || mode == null || message == null || message.isBlank() || message.length() > 300)
                throw new ValidationException("Supply a revision, maintenance mode and message of 1–300 characters");
            if (mode == Mode.SCHEDULED) {
                if (startsAt == null || endsAt == null || !startsAt.isBefore(endsAt)
                    || startsAt.getNano() % 1_000_000 != 0 || endsAt.getNano() % 1_000_000 != 0)
                    throw new ValidationException("Supply a start before the end with millisecond precision or coarser");
            } else if (startsAt != null || endsAt != null) {
                throw new ValidationException("Only scheduled maintenance takes a start and end");
            }
        }
    }

    public static class StaleSettingsException extends RuntimeException {}
    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public Settings current() {
        return read(false);
    }

    private Settings read(boolean lock) {
        return jdbc.queryForObject("SELECT revision, mode, starts_at, ends_at, message FROM platform_settings WHERE id = 1"
            + (lock ? " FOR UPDATE" : ""), (rs, row) -> {
                Timestamp start = rs.getTimestamp("starts_at");
                Timestamp end = rs.getTimestamp("ends_at");
                return new Settings(rs.getLong("revision"), Mode.valueOf(rs.getString("mode")),
                    start == null ? null : start.toInstant(), end == null ? null : end.toInstant(), rs.getString("message"));
            });
    }

    @Transactional
    public Settings update(Settings request) {
        request.validate();
        Settings before = read(true);
        if (!before.revision().equals(request.revision())) throw new StaleSettingsException();
        if (before.equals(request)) return before;
        jdbc.update("""
            UPDATE platform_settings SET revision = revision + 1, mode = ?, starts_at = ?, ends_at = ?, message = ?
            WHERE id = 1
            """, request.mode().name(), timestamp(request.startsAt()), timestamp(request.endsAt()), request.message());
        Settings after = current();
        audit.recordForCompany(null, AuditAction.PLATFORM_SETTINGS_UPDATED, "platform_settings", 1,
            Map.of("before", snapshot(before), "after", snapshot(after)));
        return after;
    }

    private static Timestamp timestamp(Instant value) {
        return value == null ? null : Timestamp.from(value);
    }

    private static Map<String, Object> snapshot(Settings s) {
        Map<String, Object> values = new java.util.LinkedHashMap<>();
        values.put("revision", s.revision());
        values.put("mode", s.mode().name());
        values.put("startsAt", s.startsAt() == null ? null : s.startsAt().toString());
        values.put("endsAt", s.endsAt() == null ? null : s.endsAt().toString());
        values.put("message", s.message());
        return values;
    }
}
