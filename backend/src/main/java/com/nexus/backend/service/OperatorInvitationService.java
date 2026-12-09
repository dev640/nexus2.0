package com.nexus.backend.service;

import com.nexus.backend.dto.CompanyInvitation;
import com.nexus.backend.domain.audit.AuditAction;
import com.nexus.backend.exception.DuplicateEmailException;
import com.nexus.backend.exception.InvitationDeliveryException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.repository.CompanyInvitationRepository;
import com.nexus.backend.repository.CompanyRepository;
import com.nexus.backend.repository.UserRepository;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@RequiredArgsConstructor
public class OperatorInvitationService {
    private final CompanyInvitationRepository invitations;
    private final CompanyRepository companies;
    private final UserRepository users;
    private final InvitationMailer mailer;
    private final TransactionTemplate transactions;
    private final AuditService audit;

    /** What was written, so the email can be sent once the insert has committed. */
    private record Issued(CompanyInvitation invitation, String companyName, String code) {}

    /**
     * Creates the invitation and emails the code.
     *
     * <p>The insert commits before the send so a delivery failure can be recorded
     * as {@code DELIVERY_FAILED} instead of vanishing with a rolled-back
     * transaction. Either way the operator sees the failure; nothing reports
     * success unless the recipient has a code.
     */
    public CompanyInvitation invite(CompanyInvitation.Create request, String operator) {
        // Refuse before writing anything: an invitation nobody can receive is worse
        // than a clear error, and the error names the missing configuration.
        mailer.requireConfigured();
        Issued issued = transactions.execute(status -> issue(request, operator));
        try {
            mailer.send(issued.invitation(), issued.companyName(), issued.code());
            return issued.invitation();
        } catch (InvitationDeliveryException ex) {
            // The row is already committed, so keep it in the history as a failed
            // delivery while the caller receives the error.
            transactions.executeWithoutResult(status -> {
                if (invitations.deliveryFailed(issued.invitation().id())) {
                    audit.recordForCompany(issued.invitation().companyId(), AuditAction.COMPANY_INVITATION_DELIVERY_FAILED,
                        "Invitation", issued.invitation().id(), Map.of());
                }
            });
            throw ex;
        }
    }

    private Issued issue(CompanyInvitation.Create request, String operator) {
        var company = companies.findByIdForUpdate(request.companyId())
            .orElseThrow(() -> new ValidationException("Company not found"));
        if (company.isSuspended()) throw new ValidationException("This company is suspended");
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (users.findFirstByEmailIgnoreCase(email).isPresent()) throw new DuplicateEmailException();

        String code = InvitationCodes.generate();
        long id = invitations.create(company.getId(), email, request.role(), operator, InvitationCodes.digest(code))
            .orElseThrow(() -> new ValidationException("A pending invitation already exists for this email"));
        audit.recordForCompany(company.getId(), AuditAction.COMPANY_INVITATION_CREATED, "Invitation", id,
            Map.of("email", email, "role", request.role().name()));
        return new Issued(invitations.details(id), company.getName(), code);
    }

    @Transactional(readOnly = true)
    public List<CompanyInvitation> list(int page) {
        if (page < 0) throw new ValidationException("Page must be zero or greater");
        return invitations.list(page);
    }

    @Transactional(readOnly = true)
    public long pendingCount() {
        return invitations.pendingCount();
    }

    @Transactional
    public void revoke(long id) {
        if (!invitations.revoke(id)) throw new ValidationException("This invitation is no longer pending");
        audit.recordForCompany(invitations.details(id).companyId(), AuditAction.COMPANY_INVITATION_REVOKED,
            "Invitation", id, Map.of());
    }
}
