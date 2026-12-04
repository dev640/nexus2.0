package com.nexus.backend.service.ai;

import com.nexus.backend.domain.project.ProjectStatus;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.domain.user.UserRole;
import com.nexus.backend.dto.ProjectResponse;
import com.nexus.backend.repository.ProjectRepository;
import com.nexus.backend.repository.SprintRepository;
import com.nexus.backend.repository.TaskRepository;
import com.nexus.backend.repository.UserRepository;
import com.nexus.backend.service.ProjectService;
import com.nexus.backend.service.SprintService;
import com.nexus.backend.service.TaskService;
import com.nexus.backend.service.WikiPageService;
import com.nexus.backend.tenant.CurrentTenant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AiActionServiceTest {

    @Mock private AiEngine engine;
    @Mock private PermissionService permissionService;
    @Mock private CompanySnapshot companySnapshot;
    @Mock private ProjectService projectService;
    @Mock private SprintService sprintService;
    @Mock private TaskService taskService;
    @Mock private WikiPageService wikiPageService;
    @Mock private ProjectRepository projectRepository;
    @Mock private SprintRepository sprintRepository;
    @Mock private TaskRepository taskRepository;
    @Mock private UserRepository userRepository;
    @Mock private CurrentTenant currentTenant;

    private AiActionService actions;

    @BeforeEach
    void setUp() {
        actions = new AiActionService(engine, permissionService, companySnapshot,
            projectService, sprintService, taskService, wikiPageService,
            projectRepository, sprintRepository, taskRepository, userRepository, currentTenant);
        when(engine.supportsCompletion()).thenReturn(true);
        when(companySnapshot.briefing()).thenReturn("COMPANY BRIEFING\n");
    }

    private static User user(UserRole role) {
        return new User("Devendra", "dev@example.com", null, role);
    }

    @Test
    void aMemberNeverReachesThePlanner() {
        when(permissionService.isAdmin(any())).thenReturn(false);

        Optional<AiActionService.Outcome> outcome =
            actions.executeIfRequested(user(UserRole.MEMBER), "Create a project called Alpha");

        assertThat(outcome).isEmpty();
        verify(engine, never()).complete(anyList());
        verify(projectService, never()).create(any());
    }

    @Test
    void anUnknownActionIsAnsweredAsAQuestion() {
        when(permissionService.isAdmin(any())).thenReturn(true);
        when(engine.complete(anyList()))
            .thenReturn("{\"action\":\"delete_everything\",\"arguments\":{}}");

        Optional<AiActionService.Outcome> outcome =
            actions.executeIfRequested(user(UserRole.ADMIN), "Delete everything");

        assertThat(outcome).isEmpty();
        verify(projectService, never()).create(any());
    }

    @Test
    void aPlainQuestionRunsNoAction() {
        when(permissionService.isAdmin(any())).thenReturn(true);
        when(engine.complete(anyList())).thenReturn("{\"action\":\"none\"}");

        assertThat(actions.executeIfRequested(user(UserRole.ADMIN), "How many tasks are open?"))
            .isEmpty();
    }

    @Test
    void anAdminProjectCommandCreatesTheProject() {
        when(permissionService.isAdmin(any())).thenReturn(true);
        when(engine.complete(anyList())).thenReturn("""
            {"action":"create_project","arguments":{"name":"Website Revamp","description":"Q1"}}
            """);
        when(projectService.create(any())).thenReturn(new ProjectResponse(
            42L, "Website Revamp", "Q1", ProjectStatus.PLANNING, null, 0, 0, 1, null, null));

        Optional<AiActionService.Outcome> outcome =
            actions.executeIfRequested(user(UserRole.ADMIN), "Create a project called Website Revamp");

        assertThat(outcome).isPresent();
        assertThat(outcome.get().ok()).isTrue();
        assertThat(outcome.get().markdown()).contains("Website Revamp").contains("#42");
        verify(projectService).create(any());
    }

    @Test
    void aPlannerFailureStillLeavesTheMessageAnswerable() {
        when(permissionService.isAdmin(any())).thenReturn(true);
        when(engine.complete(anyList()))
            .thenThrow(new AiEngineException(AiEngineException.Kind.TIMEOUT, "timeout"));

        assertThat(actions.executeIfRequested(user(UserRole.ADMIN), "Create a sprint"))
            .isEmpty();
    }
}
