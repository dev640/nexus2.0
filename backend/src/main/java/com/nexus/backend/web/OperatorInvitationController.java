package com.nexus.backend.web;

import com.nexus.backend.dto.CompanyInvitation;
import com.nexus.backend.service.OperatorInvitationService;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/invitations")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@RequiredArgsConstructor
public class OperatorInvitationController {
    private final OperatorInvitationService invitations;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CompanyInvitation invite(@Valid @RequestBody CompanyInvitation.Create request, Principal principal) {
        return invitations.invite(request, principal.getName());
    }

    @GetMapping
    public List<CompanyInvitation> list(@RequestParam(defaultValue = "0") int page) {
        return invitations.list(page);
    }

    @GetMapping("/pending-count")
    public long pendingCount() {
        return invitations.pendingCount();
    }

    @PostMapping("/{id}/revoke")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@PathVariable long id) {
        invitations.revoke(id);
    }
}
