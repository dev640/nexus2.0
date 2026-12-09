package com.nexus.backend.service;

import com.nexus.backend.domain.knowledge.KnowledgeSourceType;
import com.nexus.backend.domain.notification.Notification;
import com.nexus.backend.domain.project.Project;
import com.nexus.backend.domain.sprint.Sprint;
import com.nexus.backend.domain.task.Task;
import com.nexus.backend.domain.task.TaskStatus;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.dto.TaskRequest;
import com.nexus.backend.dto.TaskResponse;
import com.nexus.backend.dto.UserResponse;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.repository.ProjectRepository;
import com.nexus.backend.repository.SprintRepository;
import com.nexus.backend.repository.TaskRepository;
import com.nexus.backend.repository.UserRepository;
import com.nexus.backend.security.RolePolicy;
import com.nexus.backend.service.activity.ActivityEvents;
import com.nexus.backend.service.knowledge.KnowledgeEvents;
import com.nexus.backend.tenant.CurrentTenant;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class TaskService {

    private final TaskRepository taskRepository;
    private final ProjectRepository projectRepository;
    private final SprintRepository sprintRepository;
    private final UserRepository userRepository;
    private final CurrentTenant currentTenant;
    private final ApplicationEventPublisher knowledgePublisher;

    @Autowired
    @Lazy
    private NotificationService notificationService;

    public TaskService(
        TaskRepository taskRepository,
        ProjectRepository projectRepository,
        SprintRepository sprintRepository,
        UserRepository userRepository,
        CurrentTenant currentTenant,
        ApplicationEventPublisher knowledgePublisher
    ) {
        this.taskRepository = taskRepository;
        this.projectRepository = projectRepository;
        this.sprintRepository = sprintRepository;
        this.userRepository = userRepository;
        this.currentTenant = currentTenant;
        this.knowledgePublisher = knowledgePublisher;
    }

    @Transactional
    public TaskResponse create(TaskRequest request) {
        Long companyId = currentTenant.require();
        // Every parent below is resolved inside the caller's company. A task
        // belongs to a project, so a project id from another company would both
        // leak their work into this board and write ours onto theirs.
        Project project = projectRepository.findByIdAndCompanyId(request.projectId(), companyId)
            .orElseThrow(() -> new ResourceNotFoundException("Project", "id", request.projectId()));

        Task task = new Task();
        task.setTitle(request.title());
        task.setDescription(request.description());
        task.setProject(project);

        if (request.sprintId() != null) {
            Sprint sprint = sprintRepository.findByIdAndCompanyId(request.sprintId(), companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Sprint", "id", request.sprintId()));
            requireSameProject(project, sprint);
            task.setSprint(sprint);
        }

        task.setStatus(request.status());
        task.setPriority(request.priority());
        task.setStoryPoints(request.storyPoints() != null ? request.storyPoints() : 0);

        if (request.assigneeId() != null) {
            // Newly giving this task an owner is an assignment, so it needs
            // management rights.
            RolePolicy.requireWorkspaceManageRights();
            User assignee = userRepository.findByIdAndCompanyId(request.assigneeId(), companyId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", request.assigneeId()));
            task.setAssignee(assignee);
        }

        task.setLabels(request.labels());
        if (request.blocked() != null) {
            task.setBlocked(request.blocked());
        }

        Task savedTask = taskRepository.save(task);
        KnowledgeEvents.changed(knowledgePublisher, KnowledgeSourceType.TASK, savedTask.getId());
        String news = "added the task \"" + savedTask.getTitle() + "\" to \"" + project.getName() + "\"";
        if (savedTask.getAssignee() != null) {
            // The assignee hears the more useful "you were assigned" instead,
            // so the workspace copy is sent to everybody else.
            notificationService.notifyTaskAssigned(savedTask, savedTask.getAssignee());
            ActivityEvents.workspace(knowledgePublisher, Notification.Category.TASKS, news,
                "/board?task=" + savedTask.getId(), savedTask.getAssignee().getId());
        } else {
            ActivityEvents.workspace(knowledgePublisher, Notification.Category.TASKS, news,
                "/board?task=" + savedTask.getId());
        }
        return mapToResponse(savedTask);
    }

    @Transactional(readOnly = true)
    public TaskResponse findById(Long id) {
        Task task = taskRepository.findByIdAndCompanyId(id, currentTenant.require())
            .orElseThrow(() -> new ResourceNotFoundException("Task", "id", id));
        return mapToResponse(task);
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> findAll() {
        return taskRepository.findWithDetailsByCompanyId(currentTenant.require()).stream()
            .map(this::mapToResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> findByProjectId(Long projectId) {
        Project project = projectRepository.findByIdAndCompanyId(projectId, currentTenant.require())
            .orElseThrow(() -> new ResourceNotFoundException("Project", "id", projectId));
        return taskRepository.findWithDetailsByProjectId(projectId, currentTenant.require()).stream()
            .map(this::mapToResponse)
            .toList();
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> findBySprintId(Long sprintId) {
        Sprint sprint = sprintRepository.findByIdAndCompanyId(sprintId, currentTenant.require())
            .orElseThrow(() -> new ResourceNotFoundException("Sprint", "id", sprintId));
        return taskRepository.findWithDetailsBySprintId(sprintId, currentTenant.require()).stream()
            .map(this::mapToResponse)
            .toList();
    }

    @Transactional
    public TaskResponse updateStatus(Long id, TaskStatus status) {
        Task task = taskRepository.findByIdAndCompanyId(id, currentTenant.require())
            .orElseThrow(() -> new ResourceNotFoundException("Task", "id", id));
        boolean moved = task.getStatus() != status;
        task.setStatus(status);
        Task updatedTask = taskRepository.save(task);
        KnowledgeEvents.changed(knowledgePublisher, KnowledgeSourceType.TASK, updatedTask.getId());
        if (moved && updatedTask.getAssignee() != null) {
            // The owner is who a move concerns; the board itself shows everyone
            // else, so a full fan-out here would just be noise.
            ActivityEvents.toUsers(knowledgePublisher, Notification.Category.TASKS,
                "moved \"" + updatedTask.getTitle() + "\" to " + statusLabel(updatedTask.getStatus()),
                "/board?task=" + updatedTask.getId(),
                List.of(updatedTask.getAssignee().getId()));
        }
        return mapToResponse(updatedTask);
    }

    @Transactional
    public TaskResponse update(Long id, TaskRequest request) {
        Long companyId = currentTenant.require();
        Task task = taskRepository.findByIdAndCompanyId(id, companyId)
            .orElseThrow(() -> new ResourceNotFoundException("Task", "id", id));
        TaskStatus previousStatus = task.getStatus();

        // A task can be moved between projects, so honour projectId rather than
        // silently keeping the old one and ignoring part of the request body.
        Project project = projectRepository.findByIdAndCompanyId(request.projectId(), companyId)
            .orElseThrow(() -> new ResourceNotFoundException("Project", "id", request.projectId()));
        task.setProject(project);

        task.setTitle(request.title());
        task.setDescription(request.description());
        task.setStatus(request.status());
        task.setPriority(request.priority());
        // story_points is NOT NULL: an omitted field must keep the current value
        // rather than nulling the column out from under Hibernate.
        if (request.storyPoints() != null) {
            task.setStoryPoints(request.storyPoints());
        }
        task.setLabels(request.labels() != null ? request.labels() : task.getLabels());
        // Null keeps the current value; only an explicit false unblocks.
        if (request.blocked() != null) {
            task.setBlocked(request.blocked());
        }

        // Notify on a newly added assignee (not on reassignment to the same person)
        User previousAssignee = task.getAssignee();
        if (request.assigneeId() != null) {
            User assignee = userRepository.findByIdAndCompanyId(request.assigneeId(), companyId)
                .orElseThrow(() -> new ResourceNotFoundException("User", "id", request.assigneeId()));
            if (!assignee.equals(previousAssignee)) {
                // The check sits inside the "changed" branch on purpose: a
                // member editing an unrelated field still sends the assignee
                // back unchanged, and that must not be treated as assigning.
                RolePolicy.requireWorkspaceManageRights();
                task.setAssignee(assignee);
                task = taskRepository.save(task);
                notificationService.notifyTaskAssigned(task, assignee);
            }
        } else if (previousAssignee != null) {
            // Taking the task away from someone is as much a management action
            // as handing it out; clearing an already-empty assignee changes
            // nothing and stays open.
            RolePolicy.requireWorkspaceManageRights();
            task.setAssignee(null);
        }

        if (request.sprintId() != null) {
            Sprint sprint = sprintRepository.findByIdAndCompanyId(request.sprintId(), companyId)
                .orElseThrow(() -> new ResourceNotFoundException("Sprint", "id", request.sprintId()));
            // A task and its sprint must live in the same project, otherwise the
            // task silently disappears from that project's backlog and velocity.
            requireSameProject(project, sprint);
            task.setSprint(sprint);
        } else {
            task.setSprint(null);
        }

        Task updatedTask = taskRepository.save(task);
        KnowledgeEvents.changed(knowledgePublisher, KnowledgeSourceType.TASK, updatedTask.getId());
        // The edit form can change status too, so an edit that moves the task
        // tells its owner exactly like a board drag does.
        if (previousStatus != updatedTask.getStatus() && updatedTask.getAssignee() != null) {
            ActivityEvents.toUsers(knowledgePublisher, Notification.Category.TASKS,
                "moved \"" + updatedTask.getTitle() + "\" to " + statusLabel(updatedTask.getStatus()),
                "/board?task=" + updatedTask.getId(),
                List.of(updatedTask.getAssignee().getId()));
        }
        return mapToResponse(updatedTask);
    }

    /** IN_PROGRESS reads as "IN PROGRESS" in a sentence. */
    private static String statusLabel(TaskStatus status) {
        return status.name().replace('_', ' ');
    }

    @Transactional
    public void delete(Long id) {
        if (!taskRepository.existsByIdAndCompanyId(id, currentTenant.require())) {
            throw new ResourceNotFoundException("Task", "id", id);
        }
        taskRepository.deleteById(id);
        KnowledgeEvents.removed(knowledgePublisher, KnowledgeSourceType.TASK, id);
    }

    /** A sprint from another project cannot hold this task's work. */
    private void requireSameProject(Project project, Sprint sprint) {
        Project sprintProject = sprint.getProject();
        if (sprintProject == null || !project.getId().equals(sprintProject.getId())) {
            throw new ValidationException("The selected sprint belongs to a different project");
        }
    }

    private TaskResponse mapToResponse(Task task) {
        UserResponse assigneeResponse = null;
        if (task.getAssignee() != null) {
            User assignee = task.getAssignee();
            assigneeResponse = new UserResponse(
                assignee.getId(),
                assignee.getName(),
                assignee.getEmail(),
                assignee.getRole(),
                assignee.getSupabaseId() != null ? assignee.getSupabaseId().toString() : null,
                assignee.getEmployeeCode(),
                assignee.getDesignation(),
                // Reported as it is rather than defaulted to false: an untrue value
                // here would be the field silently disagreeing with the account it
                // describes, which is worse than a colleague seeing it.
                assignee.isMustChangePassword()
            );
        }

        // Copy the persistent bag into a plain list so it is fully initialized
        // inside the session and Jackson never sees a lazy proxy.
        java.util.List<String> labels = task.getLabels() == null
            ? java.util.List.of()
            : new java.util.ArrayList<>(task.getLabels());

        return new TaskResponse(
            task.getId(),
            task.getTitle(),
            task.getDescription(),
            task.getProject().getId(),
            task.getProject().getName(),
            task.getSprint() != null ? task.getSprint().getId() : null,
            task.getStatus(),
            task.getPriority(),
            task.getStoryPoints(),
            assigneeResponse,
            labels,
            task.isBlocked(),
            task.getCreatedAt(),
            task.getUpdatedAt()
        );
    }
}
