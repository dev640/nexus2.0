package com.nexus.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.nexus.backend.domain.user.PasswordResetRequest;
import com.nexus.backend.domain.user.ResetRequestStatus;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.repository.AuditLogRepository;
import com.nexus.backend.repository.PasswordResetRequestRepository;
import com.nexus.backend.repository.UserRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;

class OperatorServiceTest {

    private final AuditLogRepository audit = mock(AuditLogRepository.class);
    private final PasswordResetRequestRepository resets = mock(PasswordResetRequestRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final AdminAccountService accounts = mock(AdminAccountService.class);
    private final OperatorService service =
        new OperatorService(audit, resets, users, accounts, mock(AuditService.class));

    private PasswordResetRequest request(UserRole role) {
        User user = new User("Ada", "ada@acme.test", "x", role);
        user.setId(4L);
        PasswordResetRequest request = new PasswordResetRequest(user, null);
        request.setId(9L);
        request.setCompanyId(2L);
        when(resets.findById(9L)).thenReturn(Optional.of(request));
        when(users.findByEmail("root@nexus.test")).thenReturn(Optional.of(new User()));
        return request;
    }

    @Test
    void resolvingAnAdminRequestIssuesAPasswordOnce() {
        PasswordResetRequest request = request(UserRole.ADMIN);
        when(accounts.issueNewPassword(request.getUser())).thenReturn("one-time");

        assertThat(service.resolveAdminReset(9L, "root@nexus.test").password()).isEqualTo("one-time");
        assertThat(request.getStatus()).isEqualTo(ResetRequestStatus.RESOLVED);

        assertThatThrownBy(() -> service.resolveAdminReset(9L, "root@nexus.test"))
            .isInstanceOf(ValidationException.class);
    }

    @Test
    void aMembersRequestIsNotTheOperatorsToAnswer() {
        request(UserRole.MEMBER);

        assertThatThrownBy(() -> service.resolveAdminReset(9L, "root@nexus.test"))
            .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> service.dismissAdminReset(9L, "root@nexus.test"))
            .isInstanceOf(ResourceNotFoundException.class);
        verify(accounts, never()).issueNewPassword(any());
    }

    @Test
    void auditPageSizeIsBounded() {
        when(audit.findAllByOrderByIdDesc(any())).thenReturn(List.of());

        service.audit(null, -3, 100_000);

        verify(audit).findAllByOrderByIdDesc(PageRequest.of(0, OperatorService.MAX_PAGE_SIZE));
    }
}
