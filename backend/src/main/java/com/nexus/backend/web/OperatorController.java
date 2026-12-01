package com.nexus.backend.web;

import com.nexus.backend.dto.AdminResetRequestResponse;
import com.nexus.backend.dto.AuditEntryResponse;
import com.nexus.backend.dto.CreatedUserResponse;
import com.nexus.backend.service.OperatorService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** SUPER_ADMIN-only: the audit trail and company admins' password-reset requests. */
@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class OperatorController {

    private final OperatorService operatorService;

    public OperatorController(OperatorService operatorService) {
        this.operatorService = operatorService;
    }

    @GetMapping("/audit")
    public ResponseEntity<List<AuditEntryResponse>> audit(
        @RequestParam(required = false) Long companyId,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "50") int size
    ) {
        return ResponseEntity.ok(operatorService.audit(companyId, page, size));
    }

    @GetMapping("/admin-password-resets")
    public ResponseEntity<List<AdminResetRequestResponse>> pendingAdminResets() {
        return ResponseEntity.ok(operatorService.pendingAdminResets());
    }

    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @PostMapping("/admin-password-resets/{id}/resolve")
    public ResponseEntity<CreatedUserResponse> resolve(@PathVariable Long id, Authentication operator) {
        return ResponseEntity.ok()
            .header(HttpHeaders.CACHE_CONTROL, "no-store")
            .body(operatorService.resolveAdminReset(id, operator.getName()));
    }

    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @PostMapping("/admin-password-resets/{id}/dismiss")
    public ResponseEntity<Void> dismiss(@PathVariable Long id, Authentication operator) {
        operatorService.dismissAdminReset(id, operator.getName());
        return ResponseEntity.ok().build();
    }
}
