package com.nexus.backend.web;

import com.nexus.backend.dto.PlatformReports.*;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.service.PlatformReportsService;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.BindException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.io.IOException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@RequiredArgsConstructor
public class PlatformReportsController {
    private final PlatformReportsService reports;

    @GetMapping("/activities")
    public EventPage activities(@ModelAttribute Filters filters, @RequestParam(defaultValue = "0") int page,
                                @RequestParam(defaultValue = "20") int size) {
        return reports.events(filters, true, page, size);
    }

    @GetMapping("/audit-logs")
    public EventPage audit(@ModelAttribute Filters filters, @RequestParam(defaultValue = "0") int page,
                           @RequestParam(defaultValue = "20") int size) {
        return reports.events(filters, false, page, size);
    }

    @GetMapping("/audit-logs/export")
    public void export(@ModelAttribute Filters filters, @RequestParam(defaultValue = "csv") String format,
                       HttpServletResponse response) throws IOException {
        if (!List.of("csv", "json").contains(format)) {
            throw new ValidationException("Choose CSV or JSON");
        }
        response.setContentType("csv".equals(format) ? "text/csv;charset=UTF-8" : "application/json");
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"audit-logs." + format + "\"");
        reports.export(filters, format, response.getOutputStream());
    }

    @GetMapping("/companies/{id}/statistics")
    public CompanyStatistics company(@PathVariable long id) {
        return reports.companyStatistics(id);
    }

    @GetMapping("/statistics")
    public PlatformStatistics platform() {
        return reports.platformStatistics();
    }

    @GetMapping("/accounts/{id}/role-history")
    public List<RoleHistoryEntry> roleHistory(@PathVariable long id) {
        return reports.accountRoleHistory(id);
    }

    @ExceptionHandler({BindException.class, MethodArgumentTypeMismatchException.class})
    ResponseEntity<Map<String, String>> invalidFilter() {
        return ResponseEntity.badRequest().body(Map.of("message", "Invalid report filter or page"));
    }
}
