package com.nexus.backend.exception;

/**
 * An invitation could not be emailed.
 *
 * <p>Issuing an invitation is only useful if the recipient receives the code, so
 * a failed send is reported to the operator instead of being recorded as a
 * successful request. The two cases differ for the caller: missing mail
 * configuration is a server setup problem (503, nothing was written), while a
 * configured server that refuses the message is an upstream failure (502, the
 * invitation is kept as {@code DELIVERY_FAILED} for the history).
 */
public class InvitationDeliveryException extends RuntimeException {

    public static final String NOT_CONFIGURED =
        "Invitation email is not configured. Set SPRING_MAIL_HOST and NEXUS_INVITATIONS_FROM, then try again.";
    public static final String SEND_FAILED =
        "The invitation was created but the email could not be sent. Check the SMTP settings, then send a new invitation.";

    private final boolean configurationMissing;

    private InvitationDeliveryException(String message, boolean configurationMissing) {
        super(message);
        this.configurationMissing = configurationMissing;
    }

    public static InvitationDeliveryException notConfigured() {
        return new InvitationDeliveryException(NOT_CONFIGURED, true);
    }

    public static InvitationDeliveryException sendFailed() {
        return new InvitationDeliveryException(SEND_FAILED, false);
    }

    public boolean isConfigurationMissing() {
        return configurationMissing;
    }
}
