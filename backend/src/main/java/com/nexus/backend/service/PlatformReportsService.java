package com.nexus.backend.service;

import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.dto.PlatformReports.*;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.exception.ValidationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.io.IOException;
import java.io.OutputStream;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@PreAuthorize("hasRole('SUPER_ADMIN')")
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class PlatformReportsService {
    // Company-stamped events take precedence. Global Company targets and operator
    // account/reset events use the target recorded at the time of the action.
    private static final String COMPANY_KEY = """
        coalesce(cast(a.company_id as text), case
            when a.entity_type = 'Company' then a.entity_id
            when a.action in ('USER_CREATED','ADMIN_CREDENTIALS_REISSUED','PASSWORD_RESET_RESOLVED',
                              'PASSWORD_RESET_DISMISSED') then a.metadata->>'companyId'
        end)
        """;
    private static final String EVENTS = " from audit_log a left join companies c on cast(c.id as text) = " + COMPANY_KEY;
    private static final String COLUMNS = """
        select a.id, a.created_at, a.action, a.actor_user_id, a.actor_email,
               coalesce(a.company_id, c.id) as company_id, c.name, a.entity_type, a.entity_id
        """;
    private static final String NEWEST = " order by a.created_at desc, a.id desc";
    private static final String STATUS_ACTIONS = "a.entity_type = 'Company' and a.action in ('COMPANY_SUSPENDED','COMPANY_REINSTATED')";
    private static final RowMapper<Event> EVENT = (rs, index) -> new Event(
        rs.getLong("id"), rs.getObject("created_at", LocalDateTime.class).toString(), rs.getString("action"),
        rs.getObject("actor_user_id", Long.class), rs.getString("actor_email"), rs.getObject("company_id", Long.class),
        rs.getString("name"), rs.getString("entity_type"), rs.getString("entity_id"));

    private final NamedParameterJdbcTemplate db;

    public PlatformReportsService(DataSource dataSource) {
        var jdbc = new JdbcTemplate(dataSource);
        jdbc.setFetchSize(500); // PostgreSQL cursor inside the read transaction, including full exports.
        this.db = new NamedParameterJdbcTemplate(jdbc);
    }

    public EventPage events(Filters filters, boolean timeline, int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ValidationException("Use a non-negative page and a page size between 1 and 100");
        }
        var query = eventQuery(filters, timeline);
        long total = db.queryForObject("select count(*)" + query.sql(), query.params(), Long.class);
        var params = query.params().addValue("limit", size).addValue("offset", (long) page * size);
        var items = db.query(COLUMNS + query.sql() + NEWEST + " limit :limit offset :offset", params, EVENT);
        return new EventPage(items, total, page, size);
    }

    public void export(Filters filters, String format, OutputStream output) throws IOException {
        var query = eventQuery(filters, false);
        try (var rows = db.queryForStream(COLUMNS + query.sql() + NEWEST, query.params(), EVENT)) {
            AuditExport.write(rows.iterator(), format, output);
        }
    }

    private record Query(String sql, MapSqlParameterSource params) {}

    private Query eventQuery(Filters filters, boolean timeline) {
        var params = new MapSqlParameterSource();
        List<String> where = new ArrayList<>();
        if (timeline) {
            where.add("""
                (a.action like 'COMPANY!_%' escape '!' or a.action like 'ADMIN!_%' escape '!'
                 or a.action in ('USER_CREATED','USER_DELETED','USER_ROLE_CHANGED',
                                 'PASSWORD_RESET_RESOLVED','PASSWORD_RESET_DISMISSED'))
                """);
        }
        if (filters.companyId() != null) {
            where.add(COMPANY_KEY + " = :companyKey");
            params.addValue("companyKey", filters.companyId().toString());
        }
        if (hasText(filters.action())) {
            where.add("a.action = :action");
            params.addValue("action", filters.action().trim().toUpperCase(Locale.ROOT));
        }
        if (hasText(filters.user())) {
            where.add("(strpos(lower(a.actor_email), :actor) > 0 or cast(a.actor_user_id as text) = :actor)");
            params.addValue("actor", filters.user().trim().toLowerCase(Locale.ROOT));
        }
        if (hasText(filters.q())) {
            where.add("""
                strpos(lower(concat_ws(' ', a.action, replace(a.action, '_', ' '), a.actor_email,
                    a.actor_user_id, c.name, c.id, a.entity_type, a.entity_id)), :term) > 0
                """);
            params.addValue("term", filters.q().trim().toLowerCase(Locale.ROOT));
        }
        if (filters.from() != null && filters.to() != null && filters.from().isAfter(filters.to())) {
            throw new ValidationException("Start date must be on or before end date");
        }
        if (filters.from() != null) {
            where.add("a.created_at >= :startDate");
            params.addValue("startDate", filters.from());
        }
        if (filters.to() != null) {
            where.add("a.created_at < cast(:endDate as date) + interval '1 day'");
            params.addValue("endDate", filters.to());
        }
        return new Query(EVENTS + (where.isEmpty() ? "" : " where " + String.join(" and ", where)), params);
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    public CompanyStatistics companyStatistics(long id) {
        var params = new MapSqlParameterSource("id", id).addValue("companyKey", Long.toString(id));
        if (!db.queryForObject("select exists(select 1 from companies where id = :id)", params, Boolean.class)) {
            throw new ResourceNotFoundException("Company", "id", id);
        }
        LocalDate today = LocalDate.now();
        var heatmap = counts("audit_log a", COMPANY_KEY + " = :companyKey", params, today, true);
        var growth = counts("users", "company_id = :id", params, today, false);
        var history = db.query(COLUMNS + EVENTS + " where " + COMPANY_KEY + " = :companyKey and "
            + STATUS_ACTIONS + NEWEST, params, EVENT);
        return new CompanyStatistics(id, roles(id), heatmap, growth, history);
    }

    public PlatformStatistics platformStatistics() {
        LocalDate today = LocalDate.now();
        var params = new MapSqlParameterSource();
        var growth = counts("companies", "true", params, today, false);
        var status = db.query(buckets(false) + """
            select p.period, count(a.id) filter (where a.action = 'COMPANY_SUSPENDED') as suspended,
                   count(a.id) filter (where a.action = 'COMPANY_REINSTATED') as reinstated
            from periods p left join audit_log a on a.created_at >= p.period
                and a.created_at < p.period + interval '1 month' and a.created_at < :until and
            """ + STATUS_ACTIONS + " group by p.period order by p.period", params,
            (rs, i) -> new StatusPoint(rs.getDate(1).toLocalDate().toString().substring(0, 7),
                                      rs.getLong(2), rs.getLong(3)));
        return new PlatformStatistics(growth, roles(null), status);
    }

    // Bins include the current partial day/month and keep empty periods in the result.
    private static String buckets(boolean daily) {
        String step = daily ? "1 day" : "1 month";
        return "with periods as (select generate_series(cast(:first as timestamp), cast(:today as timestamp), "
            + "interval '" + step + "') as period) ";
    }

    private List<CountPoint> counts(String table, String predicate, MapSqlParameterSource params,
                                    LocalDate today, boolean daily) {
        String unit = daily ? "day" : "month";
        LocalDate first = daily ? today.minusDays(29) : today.withDayOfMonth(1).minusMonths(11);
        params.addValue("first", first).addValue("today", today).addValue("until", today.plusDays(1));
        String sql = buckets(daily) + ", totals as (select date_trunc('" + unit + "', created_at) as period,"
            + " count(*) as n from " + table + " where created_at >= :first and created_at < :until and "
            + predicate + " group by 1) select to_char(p.period, '" + (daily ? "YYYY-MM-DD" : "YYYY-MM")
            + "'), coalesce(t.n, 0) from periods p left join totals t using(period) order by p.period";
        return db.query(sql, params, (rs, i) -> new CountPoint(rs.getString(1), rs.getLong(2)));
    }

    private List<RoleCount> roles(Long id) {
        String where = id == null ? "" : " where company_id = :id";
        return db.query("select role, count(*) from users" + where + " group by role order by role",
            new MapSqlParameterSource("id", id), (rs, i) -> new RoleCount(rs.getString(1), rs.getLong(2)));
    }

    public List<RoleHistoryEntry> accountRoleHistory(long id) {
        var roles = Arrays.stream(UserRole.values()).map(Enum::name).toList();
        return db.query("""
            select id, created_at, actor_email,
                   case when metadata->>'from' in (:roles) then metadata->>'from' end as from_role,
                   case when metadata->>'to' in (:roles) then metadata->>'to' end as to_role
            from audit_log where entity_type = 'User' and entity_id = :target and action = 'USER_ROLE_CHANGED'
            order by created_at desc, id desc
            """, Map.of("roles", roles, "target", Long.toString(id)),
            (rs, i) -> new RoleHistoryEntry(rs.getLong(1), rs.getObject(2, LocalDateTime.class).toString(),
                rs.getString(3), rs.getString(4), rs.getString(5)));
    }
}
