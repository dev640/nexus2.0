package com.nexus.backend.service;

import com.nexus.backend.domain.audit.AuditAction;
import com.nexus.backend.dto.CompanyInvitation;
import com.nexus.backend.exception.DuplicateEmailException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.repository.CompanyInvitationRepository;
import com.nexus.backend.repository.CompanyRepository;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class InvitationAcceptanceService {
    private final CompanyInvitationRepository invitations;
    private final CompanyRepository companies;
    private final AdminAccountService accounts;
    private final AuditService audit;

    @Transactional
    public void accept(CompanyInvitation.Accept request) {
        String name = request.name().strip();
        if (name.length() < 2) throw new ValidationException("Enter a name of at least two characters");
        if (request.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ValidationException("Password must fit within 72 UTF-8 bytes");
        }
        String hash = InvitationCodes.digest(request.code());
        long companyId = invitations.targetCompany(hash).orElseThrow(InvitationAcceptanceService::unavailable);
        // Take locks in issuance order. Suspension, revocation and a second
        // acceptance cannot change the offer between the claim and provisioning.
        companies.findByIdForUpdate(companyId).filter(c -> !c.isSuspended())
            .orElseThrow(InvitationAcceptanceService::unavailable);
        var claim = invitations.claim(companyId, hash).orElseThrow(InvitationAcceptanceService::unavailable);
        try {
            var user = accounts.provisionUser(companyId, name, claim.email(), claim.role().userRole(), request.password()).user();
            audit.recordAs(user, AuditAction.USER_CREATED, "User", user.getId(),
                Map.of("via", "invitation", "invitationId", claim.id(), "role", claim.role().name()));
        } catch (DuplicateEmailException ex) {
            throw unavailable();
        } catch (ValidationException ex) {
            // Provisioning errors may contain identity-provider configuration details.
            throw new ValidationException("Account setup failed. Contact the person who invited you.");
        }
    }

    private static ValidationException unavailable() {
        return new ValidationException("This invitation is unavailable. Ask for a new invitation.");
    }
}
