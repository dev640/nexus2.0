package com.nexus.backend.service;

import com.nexus.backend.domain.knowledge.KnowledgeSourceType;
import com.nexus.backend.domain.notification.Notification;
import com.nexus.backend.domain.sprint.Sprint;
import com.nexus.backend.domain.sprint.SprintStatus;
import com.nexus.backend.domain.project.Project;
import com.nexus.backend.dto.SprintRequest;
import com.nexus.backend.dto.SprintResponse;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.repository.ProjectRepository;
import com.nexus.backend.repository.SprintRepository;
import com.nexus.backend.repository.TaskRepository;
import com.nexus.backend.service.activity.ActivityEvents;
import com.nexus.backend.service.knowledge.KnowledgeEvents;
import com.nexus.backend.tenant.CurrentTenant;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class SprintService {

    private final SprintRepository sprintRepository;
    private final ProjectRepository projectRepository;
    private final TaskRepository taskRepository;
    private final CurrentTenant currentTenant;
    private final ApplicationEventPublisher knowledgePublisher;

    @Transactional
    public SprintResponse create(SprintRequest request) {
        // The project is resolved inside the caller's company: attaching a sprint
        // to another company's project would put this company's work on their
        // board, which is the mistake tenancy exists to prevent.
        Project project = projectRepository
            .findByIdAndCompanyId(request.projectId(), currentTenant.require())
            .orElseThrow(() -> new ResourceNotFoundException("Project", "id", request.projectId()));

        if (request.endDate().isBefore(request.startDate())) {
            throw new ValidationException("End date must be after start date");
        }

        Sprint sprint = new Sprint();
        sprint.setProject(project);

        // Calculate sprint number
        long sprintCount = sprintRepository.countByProject(project);
        sprint.setNumber((int) sprintCount + 1);

        sprint.setGoal(request.goal());
        sprint.setStartDate(request.startDate());
        sprint.setEndDate(request.endDate());
        sprint.setCommittedPoints(request.committedPoints() != null ? request.committedPoints() : 0);
        sprint.setStatus(request.status() != null ? request.status() : SprintStatus.PLANNED);

        Sprint savedSprint = sprintRepository.save(sprint);
        KnowledgeEvents.changed(knowledgePublisher, KnowledgeSourceType.SPRINT, savedSprint.getId());
        ActivityEvents.workspace(knowledgePublisher, Notification.Category.PROJECTS,
            "created Sprint " + savedSprint.getNumber() + " in \"" + project.getName() + "\"",
            "/sprints?sprint=" + savedSprint.getId());

        // Update project sprint number
        project.setSprintNumber(sprint.getNumber());
        projectRepository.save(project);

        return mapToResponse(savedSprint);
    }

    @Transactional(readOnly = true)
    public SprintResponse findById(Long id) {
        Sprint sprint = sprintRepository.findByIdAndCompanyId(id, currentTenant.require())
            .orElseThrow(() -> new ResourceNotFoundException("Sprint", "id", id));
        return mapToResponse(sprint);
    }

    @Transactional(readOnly = true)
    public List<SprintResponse> findAll() {
        return sprintRepository.findByCompanyIdWithProject(currentTenant.require()).stream()
            .map(this::mapToResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<SprintResponse> findByProjectId(Long projectId) {
        Project project = projectRepository.findByIdAndCompanyId(projectId, currentTenant.require())
            .orElseThrow(() -> new ResourceNotFoundException("Project", "id", projectId));
        return sprintRepository.findByProjectIdWithProject(projectId, currentTenant.require()).stream()
            .map(this::mapToResponse)
            .toList();
    }

    @Transactional
    public SprintResponse updateStatus(Long id, SprintStatus status) {
        Sprint sprint = sprintRepository.findByIdAndCompanyId(id, currentTenant.require())
            .orElseThrow(() -> new ResourceNotFoundException("Sprint", "id", id));
        // Saving the same status again is not an event anyone needs to hear
        // about — only an actual move is.
        boolean moved = sprint.getStatus() != status;
        sprint.setStatus(status);
        Sprint updatedSprint = sprintRepository.save(sprint);
        KnowledgeEvents.changed(knowledgePublisher, KnowledgeSourceType.SPRINT, updatedSprint.getId());
        if (moved) {
            ActivityEvents.workspace(knowledgePublisher, Notification.Category.PROJECTS,
                "moved Sprint " + updatedSprint.getNumber() + " of \"" + updatedSprint.getProject().getName()
                    + "\" to " + status.name(),
                "/sprints?sprint=" + updatedSprint.getId());
        }
        return mapToResponse(updatedSprint);
    }

    /**
     * Edits a sprint in place.
     *
     * <p>The project is deliberately not reassignable: {@code projectId} in the
     * request is validated to match the sprint's current project and otherwise
     * rejected, because moving a sprint would silently orphan its tasks and
     * renumber the target project's sprint sequence. Change the goal, dates,
     * commitment or status; to move work, create a sprint on the other project.
     */
    @Transactional
    public SprintResponse update(Long id, SprintRequest request) {
        Sprint sprint = sprintRepository.findByIdAndCompanyId(id, currentTenant.require())
            .orElseThrow(() -> new ResourceNotFoundException("Sprint", "id", id));

        if (request.projectId() != null && !request.projectId().equals(sprint.getProject().getId())) {
            throw new ValidationException("A sprint cannot be moved to a different project");
        }
        if (request.endDate().isBefore(request.startDate())) {
            throw new ValidationException("End date must be after start date");
        }

        sprint.setGoal(request.goal());
        sprint.setStartDate(request.startDate());
        sprint.setEndDate(request.endDate());
        if (request.committedPoints() != null) {
            sprint.setCommittedPoints(request.committedPoints());
        }
        if (request.status() != null) {
            sprint.setStatus(request.status());
        }
        Sprint saved = sprintRepository.save(sprint);
        ActivityEvents.workspace(knowledgePublisher, Notification.Category.PROJECTS,
            "updated Sprint " + saved.getNumber() + " of \"" + saved.getProject().getName() + "\"",
            "/sprints?sprint=" + saved.getId());
        return mapToResponse(saved);
    }

    /**
     * Deletes a sprint. Only sprints with no tasks can be removed, because
     * deleting one holding tasks would either fail on the foreign key or leave
     * those tasks pointing at a sprint that no longer exists.
     */
    @Transactional
    public void delete(Long id) {
        Sprint sprint = sprintRepository.findByIdAndCompanyId(id, currentTenant.require())
            .orElseThrow(() -> new ResourceNotFoundException("Sprint", "id", id));

        long taskCount = taskRepository.countBySprint(sprint);
        if (taskCount > 0) {
            throw new ValidationException(
                "Cannot delete a sprint that still holds " + taskCount
                    + (taskCount == 1 ? " task" : " tasks")
                    + " — move or delete them first");
        }

        Project project = sprint.getProject();
        sprintRepository.delete(sprint);
        // project.sprint_number tracks the high-water mark so the next created
        // sprint is not renumbered onto a number already used by a deleted one.
        if (project != null && project.getSprintNumber() != null && project.getSprintNumber() > sprint.getNumber()) {
            project.setSprintNumber(sprint.getNumber());
            projectRepository.save(project);
        }
    }

    private SprintResponse mapToResponse(Sprint sprint) {
        return new SprintResponse(
            sprint.getId(),
            sprint.getProject().getId(),
            sprint.getProject().getName(),
            sprint.getNumber(),
            sprint.getGoal(),
            sprint.getStartDate(),
            sprint.getEndDate(),
            sprint.getCommittedPoints(),
            sprint.getStatus(),
            sprint.getCreatedAt(),
            sprint.getUpdatedAt()
        );
    }
}
