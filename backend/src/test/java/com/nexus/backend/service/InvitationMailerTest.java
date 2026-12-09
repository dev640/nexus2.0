package com.nexus.backend.service;

import com.nexus.backend.exception.InvitationDeliveryException;
import java.net.URI;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSender;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class InvitationMailerTest {

    @Test
    @SuppressWarnings("unchecked")
    void refusesToIssueAnInvitationWhenNoMailServerIsConfigured() {
        ObjectProvider<MailSender> none = mock(ObjectProvider.class);
        when(none.getIfAvailable()).thenReturn(null);
        var mailer = new InvitationMailer(none, "invitations@example.invalid", URI.create("https://nexus.invalid"));

        assertThatThrownBy(mailer::requireConfigured)
            .isInstanceOf(InvitationDeliveryException.class)
            .hasMessageContaining("SPRING_MAIL_HOST");
    }
}
