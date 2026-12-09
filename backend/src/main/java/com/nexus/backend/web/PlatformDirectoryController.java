package com.nexus.backend.web;

import com.nexus.backend.dto.AdminAccountResponse;
import com.nexus.backend.dto.CompanyAdminResponse;
import com.nexus.backend.service.PlatformDirectoryService;
import com.nexus.backend.service.PlatformDirectoryService.Page;
import com.nexus.backend.service.PlatformDirectoryService.Summary;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.Map;

@RestController
@RequestMapping("/api/admin/directory")
@RequiredArgsConstructor
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class PlatformDirectoryController {
    private final PlatformDirectoryService directory;

    @GetMapping("/companies")
    public Page<CompanyAdminResponse> companies(@RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "name") String sort, @RequestParam(defaultValue = "asc") String direction,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return directory.companies(q, sort, direction, page, size);
    }

    @GetMapping("/accounts")
    public Page<AdminAccountResponse> accounts(@RequestParam(required = false) Long companyId,
            @RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "name") String sort,
            @RequestParam(defaultValue = "asc") String direction, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return directory.accounts(companyId, q, sort, direction, page, size);
    }

    @GetMapping("/summary")
    public Summary summary() {
        return directory.summary();
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<Map<String, String>> invalidParameter() {
        return ResponseEntity.badRequest().body(Map.of("message", "Invalid numeric directory parameter"));
    }
}
