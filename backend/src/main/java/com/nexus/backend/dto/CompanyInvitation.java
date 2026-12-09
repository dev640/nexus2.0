package com.nexus.backend.dto;

import com.nexus.backend.domain.user.UserRole;
import jakarta.validation.constraints.*;
import java.time.Instant;

public record CompanyInvitation(long id, long companyId, String email, Role role,
                                String invitedBy, String status, Instant createdAt,
                                Instant expiresAt, Instant acceptedAt) {
    /** Explicit allowlist. Adding a platform role never makes it invitable. */
    public enum Role {
        ADMIN, MANAGER, DEVELOPER, MEMBER, VIEWER;

        public UserRole userRole() { return UserRole.valueOf(name()); }
    }

    public record Create(@NotNull @Positive Long companyId,
                         @NotBlank @Email @Size(max = 255) String email,
                         @NotNull Role role) {}

    public record Accept(@NotNull @Pattern(regexp = "[A-Za-z0-9_-]{43}", message = "Enter the code from your invitation") String code,
                         @NotBlank @Size(min = 2, max = 100) String name,
                         @NotBlank @Size(min = 10, max = 72) String password) {}
}
