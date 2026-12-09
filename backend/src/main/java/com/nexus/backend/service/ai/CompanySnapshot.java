package com.nexus.backend.service.ai;

import com.nexus.backend.domain.project.Project;
import com.nexus.backend.domain.sprint.Sprint;
import com.nexus.backend.domain.sprint.SprintStatus;
import com.nexus.backend.domain.task.Task;
import com.nexus.backend.domain.task.TaskPriority;
import com.nexus.backend.domain.task.TaskStatus;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.repository.ProjectRepository;
import com.nexus.backend.repository.SprintRepository;
import com.nexus.backend.repository.TaskRepository;
import com.nexus.backend.repository.UserRepository;
import com.nexus.backend.repository.WikiPageRepository;
import com.nexus.backend.tenant.CurrentTenant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * A live, bounded briefing of the caller's company or selected project, for the AI prompt.
 *
 * <p>Retrieval answers "what does this document say"; it cannot answer "how many
 * open tasks does this company have" or "who owns the most urgent work", because
 * those need the whole table rather than six ranked chunks. This service reads
 * the company's projects, sprints, tasks and members directly and renders them
 * into a compact block that sits in the prompt above the retrieved context.
 *
 * <p>Two deliberate limits: it is always scoped to the caller's company (a
 * company-less SUPER_ADMIN gets nothing rather than everything), and every list
 * is capped so the block cannot crowd out the retrieved context or the answer.
 * A failure here degrades to no briefing — it must never fail a question.
 */
@Service
public class CompanySnapshot {

    private static final Logger log = LoggerFactory.getLogger(CompanySnapshot.class);

    private static final int MAX_PROJECTS = 15;
    private static final int MAX_SPRINTS = 8;
    private static final int MAX_OPEN_TASKS = 15;
    private static final int MAX_MEMBERS = 20;
    private static final int MAX_GOAL_CHARS = 90;
    private static final int MAX_TITLE_CHARS = 90;

    private final ProjectRepository projectRepository;
    private final SprintRepository sprintRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final WikiPageRepository wikiPageRepository;
    private final CurrentTenant currentTenant;

    public CompanySnapshot(
            ProjectRepository projectRepository,
            SprintRepository sprintRepository,
            TaskRepository taskRepository,
            UserRepository userRepository,
            WikiPageRepository wikiPageRepository,
            CurrentTenant currentTenant) {
        this.projectRepository = projectRepository;
        this.sprintRepository = sprintRepository;
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
        this.wikiPageRepository = wikiPageRepository;
        this.currentTenant = currentTenant;
    }

    /** The briefing block, or an empty string when there is nothing to say. */
    @Transactional(readOnly = true)
    public String briefing() {
        return briefing(null);
    }

    /** A workspace briefing, optionally narrowed to one company-owned project. */
    @Transactional(readOnly = true)
    public String briefing(Long projectId) {
        Long companyId = currentTenant.orNull();
        if (companyId == null) {
            // A SUPER_ADMIN belongs to no company, so there is no correct
            // company-wide answer to give.
            return "";
        }
        try {
            return build(companyId, projectId);
        } catch (RuntimeException e) {
            // The briefing is an enhancement; a broken read must not cost the
            // user their answer.
            log.debug("Company briefing unavailable: {}", e.getMessage());
            return "";
        }
    }

    private String build(Long companyId, Long projectId) {
        List<Project> projects;
        List<Sprint> sprints;
        List<Task> tasks;
        List<User> members;
        long wikiPages;

        if (projectId == null) {
            projects = projectRepository.findByCompanyId(companyId);
            // Fetch relations used below in one query instead of triggering
            // lazy loads while rendering each task and sprint.
            sprints = sprintRepository.findByCompanyIdWithProject(companyId);
            tasks = taskRepository.findWithDetailsByCompanyId(companyId);
            members = userRepository.findByCompanyIdOrderByIdAsc(companyId);
            wikiPages = wikiPageRepository.countByCompanyId(companyId);
        } else {
            Project project = projectRepository.findByIdAndCompanyId(projectId, companyId).orElse(null);
            // A foreign or deleted project must never fall back to a global
            // briefing; retrieval is scoped to this same company and project.
            if (project == null) return "";
            projects = List.of(project);
            sprints = sprintRepository.findByProjectIdWithProject(projectId, companyId);
            tasks = taskRepository.findWithDetailsByProjectId(projectId, companyId);
            Map<Long, User> assignedMembers = new LinkedHashMap<>();
            for (Task task : tasks) {
                User assignee = task.getAssignee();
                if (assignee != null) assignedMembers.putIfAbsent(assignee.getId(), assignee);
            }
            members = List.copyOf(assignedMembers.values());
            wikiPages = wikiPageRepository.countByProjectIdAndCompanyId(projectId, companyId);
        }

        int done = 0;
        int blocked = 0;
        int unassigned = 0;
        for (Task task : tasks) {
            if (task.getStatus() == TaskStatus.DONE) {
                done++;
            } else {
                if (task.getAssignee() == null) unassigned++;
            }
            if (task.isBlocked()) blocked++;
        }
        int open = tasks.size() - done;

        StringBuilder sb = new StringBuilder();
        if (projectId == null) {
            sb.append("COMPANY BRIEFING (live workspace data for the whole company — authoritative for ")
              .append("totals, status and ownership):\n");
        } else {
            sb.append("PROJECT BRIEFING (live data for project #").append(projectId)
              .append(" — authoritative for project totals, status and ownership):\n");
        }
        sb.append("Today is ").append(LocalDate.now()).append(".\n");
        sb.append("Projects: ").append(projects.size())
          .append(" · Sprints: ").append(sprints.size())
          .append(" · Tasks: ").append(tasks.size())
          .append(" · Members: ").append(members.size())
          .append(" · Wiki pages: ").append(wikiPages).append('\n');
        sb.append("Tasks: ").append(open).append(" open, ").append(done).append(" done, ")
          .append(blocked).append(" blocked, ")
          .append(unassigned).append(" open and unassigned.\n");

        appendProjects(sb, projects);
        appendSprints(sb, sprints, tasks);
        appendOpenTasks(sb, tasks, open);
        appendMembers(sb, members);
        return sb.toString();
    }

    private void appendProjects(StringBuilder sb, List<Project> projects) {
        if (projects.isEmpty()) return;
        sb.append("PROJECTS:\n");
        int shown = 0;
        for (Project project : projects) {
            if (shown++ >= MAX_PROJECTS) {
                sb.append("- … ").append(projects.size() - MAX_PROJECTS).append(" more\n");
                break;
            }
            sb.append("- #").append(project.getId()).append(' ').append(project.getName())
              .append(" — ").append(project.getStatus())
              .append(", health ").append(project.getHealth())
              .append(", progress ").append(project.getProgress() == null ? 0 : project.getProgress())
              .append("%\n");
        }
    }

    private void appendSprints(StringBuilder sb, List<Sprint> sprints, List<Task> tasks) {
        if (sprints.isEmpty()) {
            sb.append("ACTIVE SPRINT METRICS: no active sprint.\n");
            return;
        }
        List<Sprint> activeSprints = sprints.stream()
            .filter(sprint -> sprint.getStatus() == SprintStatus.ACTIVE)
            .toList();
        if (!activeSprints.isEmpty()) {
            sb.append("ACTIVE SPRINT METRICS (authoritative live totals; use these exact values for current-sprint questions):\n");
            for (Sprint sprint : activeSprints) {
                appendSprintMetrics(sb, sprint, tasks);
            }
        } else {
            sb.append("ACTIVE SPRINT METRICS: no active sprint.\n");
        }

        sb.append("SPRINTS (newest last):\n");
        int start = Math.max(0, sprints.size() - MAX_SPRINTS);
        for (int i = start; i < sprints.size(); i++) {
            Sprint sprint = sprints.get(i);
            String projectName = sprint.getProject() != null ? sprint.getProject().getName() : "no project";
            sb.append("- #").append(sprint.getId())
              .append(" Sprint ").append(sprint.getNumber()).append(" of ").append(projectName)
              .append(" — ").append(sprint.getStatus())
              .append(", ").append(sprint.getStartDate()).append(" → ").append(sprint.getEndDate())
              .append(", ").append(sprint.getCommittedPoints() == null ? 0 : sprint.getCommittedPoints())
              .append(" committed pts, goal: ").append(trim(sprint.getGoal(), MAX_GOAL_CHARS)).append('\n');
        }
    }

    private void appendSprintMetrics(StringBuilder sb, Sprint sprint, List<Task> tasks) {
        String projectName = sprint.getProject() != null ? sprint.getProject().getName() : "no project";
        int committed = sprint.getCommittedPoints() == null ? 0 : sprint.getCommittedPoints();
        int completed = tasks.stream()
            .filter(task -> task.getSprint() != null && sprint.getId().equals(task.getSprint().getId()))
            .filter(task -> task.getStatus() == TaskStatus.DONE)
            .mapToInt(task -> task.getStoryPoints() == null ? 0 : task.getStoryPoints())
            .sum();
        int remaining = Math.max(committed - completed, 0);
        int completionPercent = committed > 0
            ? Math.min(100, Math.round(100.0f * completed / committed))
            : 0;

        sb.append("- Sprint ").append(sprint.getNumber()).append(" of ").append(projectName)
          .append(" (#").append(sprint.getId()).append(") — ").append(sprint.getStatus())
          .append(": ").append(completed).append(" points completed / ").append(committed)
          .append(" committed, ").append(remaining).append(" remaining, ")
          .append(completionPercent).append("% complete; goal: ")
          .append(trim(sprint.getGoal(), MAX_GOAL_CHARS)).append('\n');
    }

    private void appendOpenTasks(StringBuilder sb, List<Task> tasks, int openCount) {
        if (openCount == 0) return;
        List<Task> openTasks = tasks.stream()
            .filter(task -> task.getStatus() != TaskStatus.DONE)
            .sorted(Comparator
                .comparing((Task task) -> task.getPriority() == null ? TaskPriority.MEDIUM : task.getPriority())
                .reversed()
                .thenComparing(Task::getId))
            .toList();

        sb.append("OPEN TASKS (most urgent first):\n");
        int shown = 0;
        for (Task task : openTasks) {
            if (shown++ >= MAX_OPEN_TASKS) {
                sb.append("- … ").append(openTasks.size() - MAX_OPEN_TASKS).append(" more open tasks\n");
                break;
            }
            sb.append("- #").append(task.getId()).append(' ').append(trim(task.getTitle(), MAX_TITLE_CHARS))
              .append(" [").append(task.getStatus()).append(", ").append(task.getPriority())
              .append(", ").append(task.getProject() != null ? task.getProject().getName() : "no project")
              .append(", ").append(task.getAssignee() != null
                  ? "assigned to " + task.getAssignee().getName()
                  : "unassigned")
              .append(task.isBlocked() ? ", blocked" : "")
              .append("]\n");
        }
    }

    private void appendMembers(StringBuilder sb, List<User> members) {
        if (members.isEmpty()) return;
        sb.append("MEMBERS:\n");
        int shown = 0;
        for (User member : members) {
            if (shown++ >= MAX_MEMBERS) {
                sb.append("- … ").append(members.size() - MAX_MEMBERS).append(" more\n");
                break;
            }
            sb.append("- #").append(member.getId()).append(' ').append(member.getName())
              .append(" <").append(member.getEmail()).append("> (").append(member.getRole()).append(")\n");
        }
    }

    private static String trim(String text, int max) {
        if (text == null || text.isBlank()) return "—";
        String normalized = text.trim().replaceAll("\\s+", " ");
        return normalized.length() <= max ? normalized : normalized.substring(0, max) + "…";
    }
}
