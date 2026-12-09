package com.nexus.backend.service;

import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.dto.AdminAccountResponse;
import com.nexus.backend.dto.CompanyAdminResponse;
import com.nexus.backend.exception.ValidationException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class PlatformDirectoryService {
    private final NamedParameterJdbcTemplate db;

    public record Page<T>(List<T> items, long total, int page, int size) {}
    public record Summary(long totalCompanies, long activeCompanies, long suspendedCompanies,
                          long recentCompanies, long totalAccounts, long pendingInvites) {}

    private static final Map<String, String> COMPANY_SORT = Map.of(
        "id", "c.id", "name", "lower(c.name)", "status", "c.status", "createdAt", "c.created_at",
        "employeeCount", "employee_count", "lastActiveAt", "last_active_at");
    private static final Map<String, String> ACCOUNT_SORT = Map.of(
        "id", "u.id", "name", "lower(u.name)", "email", "lower(u.email)", "role", "u.role",
        "companyName", "lower(c.name)", "companyStatus", "c.status", "lastLoginAt", "u.last_login_at",
        "lastActiveAt", "u.last_active_at");

    public Page<CompanyAdminResponse> companies(String q, String sort, String direction, int page, int size) {
        var params = new MapSqlParameterSource("q", q.strip());
        String filter = q.isBlank() ? "" : " where strpos(lower(c.name), lower(:q)) > 0";
        String rows = """
            select c.id, c.name, c.status, c.created_at, count(u.id) as employee_count,
                   max(u.last_active_at) as last_active_at
              from companies c left join users u on u.company_id = c.id
            """ + filter + " group by c.id";
        String order = orderBy(COMPANY_SORT, sort, direction, "c.id");
        return page("select count(*) from companies c" + filter, rows + order, params, page, size,
            (rs, i) -> new CompanyAdminResponse(rs.getLong("id"), rs.getString("name"), rs.getString("status"),
                rs.getLong("employee_count"), rs.getObject("created_at", LocalDateTime.class), instant(rs, "last_active_at")));
    }

    public Page<AdminAccountResponse> accounts(Long companyId, String q, String sort, String direction, int page, int size) {
        var params = new MapSqlParameterSource("q", q.strip());
        String filter = " where true";
        if (companyId != null) {
            filter += " and u.company_id = :companyId";
            params.addValue("companyId", companyId);
        }
        if (!q.isBlank()) {
            filter += " and (strpos(lower(u.name), lower(:q)) > 0 or strpos(lower(u.email), lower(:q)) > 0)";
        }
        String rows = """
            select u.id, u.name, u.email, u.role, u.employee_code, u.must_change_password, u.company_id,
                   c.name as company_name, c.status as company_status, u.last_login_at, u.last_active_at
              from users u left join companies c on c.id = u.company_id
            """ + filter;
        String order = orderBy(ACCOUNT_SORT, sort, direction, "u.id");
        return page("select count(*) from users u" + filter, rows + order, params, page, size,
            (rs, i) -> new AdminAccountResponse(rs.getLong("id"), rs.getString("name"), rs.getString("email"),
                UserRole.valueOf(rs.getString("role")), rs.getString("employee_code"), rs.getBoolean("must_change_password"),
                rs.getObject("company_id", Long.class), rs.getString("company_name"), rs.getString("company_status"),
                instant(rs, "last_login_at"), instant(rs, "last_active_at")));
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        var value = rs.getTimestamp(column);
        return value == null ? null : value.toInstant();
    }

    private static String orderBy(Map<String, String> fields, String sort, String direction, String id) {
        String field = fields.get(sort);
        if (field == null || !List.of("asc", "desc").contains(direction)) {
            throw new ValidationException("Invalid directory sort field or direction");
        }
        return " order by " + field + " " + direction + " nulls last, " + id;
    }

    private <T> Page<T> page(String count, String rows, MapSqlParameterSource params, int page, int size,
                             RowMapper<T> mapper) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ValidationException("Use a non-negative page and a size between 1 and 100");
        }
        long total = db.queryForObject(count, params, Long.class);
        params.addValue("size", size).addValue("offset", (long) page * size);
        return new Page<>(db.query(rows + " limit :size offset :offset", params, mapper), total, page, size);
    }

    public Summary summary() {
        return db.getJdbcOperations().queryForObject("""
            select count(*), count(*) filter (where status = 'ACTIVE'), count(*) filter (where status = 'SUSPENDED'),
                   count(*) filter (where created_at between localtimestamp - interval '30 days' and localtimestamp),
                   (select count(*) from users),
                   (select count(*) from company_invitations where status = 'PENDING' and expires_at > current_timestamp)
              from companies
            """, (rs, i) -> new Summary(rs.getLong(1), rs.getLong(2), rs.getLong(3),
                                        rs.getLong(4), rs.getLong(5), rs.getLong(6)));
    }
}
