package com.nexus.backend.service;

import com.nexus.backend.domain.audit.AuditAction;
import com.nexus.backend.domain.user.PasswordResetRequest;
import com.nexus.backend.domain.user.ResetRequestStatus;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.dto.AdminResetRequestResponse;
import com.nexus.backend.dto.AuditEntryResponse;
import com.nexus.backend.dto.CreatedUserResponse;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.repository.AuditLogRepository;
import com.nexus.backend.repository.PasswordResetRequestRepository;
import com.nexus.backend.repository.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * The SUPER_ADMIN's cross-company work beyond companies themselves: reading the
 * audit trail, and answering password-reset requests from company admins, whom
 * nobody inside their own company may be able to help. Reachable only from a
 * {@code hasRole('SUPER_ADMIN')} controller.
 */
@Service
public class OperatorService {

    static final int MAX_PAGE_SIZE = 100;

    private final AuditLogRepository auditLogRepository;
    private final PasswordResetRequestRepository resetRequestRepository;
    private final UserRepository userRepository;
    private final AdminAccountService adminAccountService;
    private final AuditService auditService;

    public OperatorService(
        AuditLogRepository auditLogRepository,
        PasswordResetRequestRepository resetRequestRepository,
        UserRepository userRepository,
        AdminAccountService adminAccountService,
        AuditService auditService
    ) {
        this.auditLogRepository = auditLogRepository;
        this.resetRequestRepository = resetRequestRepository;
        this.userRepository = userRepository;
        this.adminAccountService = adminAccountService;
        this.auditService = auditService;
    }

    /** Newest first. A company filter shows only rows stamped with that company. */
    @Transactional(readOnly = true)
    public List<AuditEntryResponse> audit(Long companyId, int page, int size) {
        Pageable window = PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, MAX_PAGE_SIZE));
        var rows = companyId == null
            ? auditLogRepository.findAllByOrderByIdDesc(window)
            : auditLogRepository.findByCompanyIdOrderByIdDesc(companyId, window);
        return rows.stream().map(AuditEntryResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public List<AdminResetRequestResponse> pendingAdminResets() {
        return resetRequestRepository
            .findByUserRoleAndStatus(UserRole.ADMIN, ResetRequestStatus.PENDING)
            .stream().map(AdminResetRequestResponse::from).toList();
    }

    /** Issues the requesting admin a new password, returned once. */
    @Transactional
    public CreatedUserResponse resolveAdminReset(Long requestId, String operatorEmail) {
        PasswordResetRequest request = pendingAdminRequest(requestId);
        User admin = request.getUser();
        String password = adminAccountService.issueNewPassword(admin);
        close(request, ResetRequestStatus.RESOLVED, operatorEmail, AuditAction.PASSWORD_RESET_RESOLVED);
        return new CreatedUserResponse(
            admin.getId(), admin.getName(), admin.getEmail(), admin.getRole(), password);
    }

    @Transactional
    public void dismissAdminReset(Long requestId, String operatorEmail) {
        close(pendingAdminRequest(requestId), ResetRequestStatus.DISMISSED, operatorEmail,
            AuditAction.PASSWORD_RESET_DISMISSED);
    }

    /** A request by anyone but a company admin is not the operator's to answer. */
    private PasswordResetRequest pendingAdminRequest(Long requestId) {
        PasswordResetRequest request = resetRequestRepository.findById(requestId)
            .filter(found -> found.getUser().getRole() == UserRole.ADMIN)
            .orElseThrow(() -> new ResourceNotFoundException("Password reset request", "id", requestId));
        if (request.getStatus() != ResetRequestStatus.PENDING) {
            throw new ValidationException("That request has already been answered");
        }
        return request;
    }

    private void close(PasswordResetRequest request, ResetRequestStatus status, String operatorEmail,
                       AuditAction action) {
        User operator = userRepository.findByEmail(operatorEmail)
            .orElseThrow(() -> new ResourceNotFoundException("User", "email", operatorEmail));
        request.setStatus(status);
        request.setResolvedAt(LocalDateTime.now());
        request.setResolvedBy(operator);
        resetRequestRepository.save(request);
        auditService.record(action, "PasswordResetRequest", request.getId(),
            Map.of("targetUserId", request.getUser().getId(), "companyId", request.getCompanyId()));
    }
}
