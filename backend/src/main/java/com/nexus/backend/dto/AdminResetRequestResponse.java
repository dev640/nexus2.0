package com.nexus.backend.dto;

import com.nexus.backend.domain.user.PasswordResetRequest;

import java.time.LocalDateTime;

/** A company admin's reset request as the operator sees it: metadata only, no note. */
public record AdminResetRequestResponse(
    Long id,
    Long companyId,
    String companyName,
    Long userId,
    String email,
    LocalDateTime requestedAt
) {
    public static AdminResetRequestResponse from(PasswordResetRequest request) {
        var user = request.getUser();
        var company = user.getCompany();
        return new AdminResetRequestResponse(request.getId(), request.getCompanyId(),
            company == null ? null : company.getName(), user.getId(), user.getEmail(),
            request.getRequestedAt());
    }
}
