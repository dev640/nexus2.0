package com.nexus.backend.security;

import com.nexus.backend.domain.user.UserRole;

/** Marks a target identity used only inside an operator-bound read-only request. */
public final class SupportPreviewPrincipal extends NexusUserPrincipal {
    public SupportPreviewPrincipal(Long user, String email, UserRole role, Long company, int version) {
        super(user, email, "", role, company, false, false, version);
    }
}
