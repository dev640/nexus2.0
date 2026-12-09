package com.nexus.backend.web;

import com.nexus.backend.dto.CompanyInvitation;
import com.nexus.backend.service.InvitationAcceptanceService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class InvitationAcceptanceController {
    private final InvitationAcceptanceService invitations;

    @PostMapping("/api/auth/invitations/accept")
    @PreAuthorize("permitAll()")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void accept(@Valid @RequestBody CompanyInvitation.Accept request) {
        invitations.accept(request);
    }
}
