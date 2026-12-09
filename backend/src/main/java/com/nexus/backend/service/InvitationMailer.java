package com.nexus.backend.service;

import com.nexus.backend.dto.CompanyInvitation;
import com.nexus.backend.exception.InvitationDeliveryException;
import java.net.URI;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSender;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.stereotype.Service;

@Service
public class InvitationMailer {
    private static final Logger log = LoggerFactory.getLogger(InvitationMailer.class);
    private final ObjectProvider<MailSender> senders;
    private final String from;
    private final URI acceptancePage;

    public InvitationMailer(ObjectProvider<MailSender> senders,
                            @Value("${nexus.invitations.from:invitations@localhost.invalid}") String from,
                            @Value("${nexus.invitations.frontend-origin:http://localhost:5173}") URI origin) {
        this.senders = senders;
        this.from = from;
        boolean local = "http".equals(origin.getScheme()) &&
            ("localhost".equals(origin.getHost()) || "127.0.0.1".equals(origin.getHost()));
        if (origin.getHost() == null || origin.getUserInfo() != null ||
            (!"https".equals(origin.getScheme()) && !local)) {
            throw new IllegalArgumentException("Set nexus.invitations.frontend-origin to the HTTPS frontend origin");
        }
        this.acceptancePage = origin.resolve("/invitation");
        if (senders.getIfAvailable() == null) {
            log.error("Invitation email is not configured (no MailSender). Set SPRING_MAIL_HOST and "
                + "NEXUS_INVITATIONS_FROM; invitations will be refused until then.");
        }
    }

    /**
     * Called before an invitation is written, so an unconfigured server produces
     * no undeliverable row and the operator sees the real cause.
     */
    public void requireConfigured() {
        if (senders.getIfAvailable() == null) throw InvitationDeliveryException.notConfigured();
    }

    public void send(CompanyInvitation invitation, String companyName, String code) {
        requireConfigured();
        MailSender sender = senders.getIfAvailable();
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(invitation.email());
        message.setSubject("Your Nexus company invitation");
        message.setText("""
            You have been invited to join %s as %s on Nexus.

            Open %s and enter this single-use code:

            %s

            It expires at %s. If you were not expecting this invitation, you can ignore this message.
            """.formatted(companyName, invitation.role(), acceptancePage, code, invitation.expiresAt()));
        try {
            sender.send(message);
        } catch (MailException ex) {
            // SMTP errors can quote the original message, including the credential,
            // so only the failure kind is logged.
            log.error("Invitation {} delivery failed ({})", invitation.id(), ex.getClass().getSimpleName());
            throw InvitationDeliveryException.sendFailed();
        }
    }
}
