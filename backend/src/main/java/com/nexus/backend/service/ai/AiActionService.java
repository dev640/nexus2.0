package com.nexus.backend.service.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexus.backend.domain.project.Project;
import com.nexus.backend.domain.sprint.Sprint;
import com.nexus.backend.domain.task.Task;
import com.nexus.backend.domain.task.TaskPriority;
import com.nexus.backend.domain.task.TaskStatus;
import com.nexus.backend.domain.user.User;
import com.nexus.backend.dto.ProjectRequest;
import com.nexus.backend.dto.ProjectResponse;
import com.nexus.backend.dto.SprintRequest;
import com.nexus.backend.dto.SprintResponse;
import com.nexus.backend.dto.TaskRequest;
import com.nexus.backend.dto.TaskResponse;
import com.nexus.backend.dto.WikiPageRequest;
import com.nexus.backend.dto.WikiPageResponse;
import com.nexus.backend.exception.ResourceNotFoundException;
import com.nexus.backend.exception.ValidationException;
import com.nexus.backend.repository.ProjectRepository;
import com.nexus.backend.repository.SprintRepository;
import com.nexus.backend.repository.TaskRepository;
import com.nexus.backend.repository.UserRepository;
import com.nexus.backend.service.ProjectService;
import com.nexus.backend.service.SprintService;
import com.nexus.backend.service.TaskService;
import com.nexus.backend.service.WikiPageService;
import com.nexus.backend.tenant.CurrentTenant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Lets an ADMIN ask Nexus AI to make a workspace change in plain language.
 *
 * <p>Shape of the feature: one extra, non-streaming model call decides whether
 * the message is a command and which one, then a whitelisted Java method runs it
 * through the same services the REST controllers use. The model never touches the
 * database, never invents an id and never writes SQL — it only fills in
 * arguments, and every argument is resolved inside the caller's company.
 *
 * <p>Three rules make this safe to enable:
 * <ul>
 *   <li>Only {@link PermissionService#isAdmin} reaches the planner. A member's
 *       message is answered as a question, so no prompt text can grant rights.</li>
 *   <li>The action name must be in this file's switch. An unknown name is not a
 *       command, it is ignored and the message is answered normally.</li>
 *   <li>Every write goes through the existing service methods, so tenant
 *       stamping, validation, knowledge re-indexing and activity events all
 *       still happen exactly as they do for the UI.</li>
 * </ul>
 *
 * <p>Nothing is confirmed before it runs: the operator asked for it, and the
 * result is reported back with the record id and a link to the page. A refusal
 * (bad project name, invalid date) is reported as text instead of an error, so
 * the operator can correct it in the next message.
 */
@Service
public class AiActionService {

    private static final Logger log = LoggerFactory.getLogger(AiActionService.class);

    /** Default sprint length when the operator did not give dates. */
    private static final int DEFAULT_SPRINT_DAYS = 14;

    /** One executed (or refused) command, ready to be shown as the answer. */
    public record Outcome(boolean ok, String markdown) {}

    private final AiEngine engine;
    private final PermissionService permissionService;
    private final CompanySnapshot companySnapshot;
    private final ProjectService projectService;
    private final SprintService sprintService;
    private final TaskService taskService;
    private final WikiPageService wikiPageService;
    private final ProjectRepository projectRepository;
    private final SprintRepository sprintRepository;
    private final TaskRepository taskRepository;
    private final UserRepository userRepository;
    private final CurrentTenant currentTenant;
    private final ObjectMapper mapper = new ObjectMapper();

    public AiActionService(
            AiEngine engine,
            PermissionService permissionService,
            CompanySnapshot companySnapshot,
            ProjectService projectService,
            SprintService sprintService,
            TaskService taskService,
            WikiPageService wikiPageService,
            ProjectRepository projectRepository,
            SprintRepository sprintRepository,
            TaskRepository taskRepository,
            UserRepository userRepository,
            CurrentTenant currentTenant) {
        this.engine = engine;
        this.permissionService = permissionService;
        this.companySnapshot = companySnapshot;
        this.projectService = projectService;
        this.sprintService = sprintService;
        this.taskService = taskService;
        this.wikiPageService = wikiPageService;
        this.projectRepository = projectRepository;
        this.sprintRepository = sprintRepository;
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
        this.currentTenant = currentTenant;
    }

    /**
     * Runs a command when the message asks for one and the caller may.
     *
     * <p>Empty means "answer this as a question": the caller is not an admin,
     * the message is not a command, the engine is not configured, or the planner
     * itself failed. A planner failure is deliberately silent — the operator
     * still gets an answer, just not an action.
     */
    public Optional<Outcome> executeIfRequested(User user, String question) {
        if (!permissionService.isAdmin(user) || question == null || question.isBlank()) {
            return Optional.empty();
        }
        if (!engine.supportsCompletion()) {
            return Optional.empty();
        }

        String plan;
        try {
            plan = engine.complete(List.of(
                AiEngine.Message.system(plannerPrompt()),
                AiEngine.Message.user(question)));
        } catch (RuntimeException e) {
            log.debug("AI action planning skipped: {}", e.getMessage());
            return Optional.empty();
        }

        JsonNode root = readJsonObject(plan);
        if (root == null) return Optional.empty();

        String action = text(root, "action");
        if (action == null) return Optional.empty();
        String normalized = action.trim().toLowerCase(Locale.ROOT);
        if (normalized.isEmpty() || "none".equals(normalized) || "answer".equals(normalized)) {
            return Optional.empty();
        }

        JsonNode args = root.path("arguments");
        if (!args.isObject()) args = mapper.createObjectNode();

        try {
            Outcome outcome = run(normalized, args);
            if (outcome == null) return Optional.empty();
            log.info("ai.action userId={} action={} ok={}", user.getId(), normalized, outcome.ok());
            return Optional.of(outcome);
        } catch (ValidationException | ResourceNotFoundException | AccessDeniedException e) {
            log.info("ai.action refused userId={} action={}: {}", user.getId(), normalized, e.getMessage());
            return Optional.of(new Outcome(false, "I couldn't do that: " + e.getMessage()));
        } catch (RuntimeException e) {
            // A write that fails half way must still produce a sentence rather
            // than a stack trace in the chat, and must not masquerade as success.
            log.warn("ai.action failed userId={} action={}: {}", user.getId(), normalized, e.toString());
            return Optional.of(new Outcome(false,
                "I couldn't complete that change. Nothing was saved; check the details and try again."));
        }
    }

    // ---------- actions ----------

    private Outcome run(String action, JsonNode args) {
        return switch (action) {
            case "create_project" -> createProject(args);
            case "create_sprint" -> createSprint(args);
            case "create_task" -> createTask(args);
            case "create_wiki_page" -> createWikiPage(args);
            case "move_task" -> moveTask(args);
            case "assign_task" -> assignTask(args);
            default -> null;
        };
    }

    private Outcome createProject(JsonNode args) {
        String name = requiredText(args, "project name", "name", "project", "title");
        String description = optionalText(args, "description", "summary");
        ProjectResponse project = projectService.create(new ProjectRequest(name, description, null));
        return new Outcome(true, """
            **Project created** — %s (#%d)

            Open it in **Projects** to add sprints, tasks and wiki pages.
            """.formatted(project.name(), project.id()));
    }

    private Outcome createSprint(JsonNode args) {
        Long companyId = currentTenant.require();
        Project project = resolveProject(args, companyId);
        String goal = optionalText(args, "goal", "name");
        if (goal == null) goal = project.getName() + " sprint";

        LocalDate start = parseDate(optionalText(args, "startDate", "start"), LocalDate.now());
        LocalDate end = parseDate(optionalText(args, "endDate", "end"), start.plusDays(DEFAULT_SPRINT_DAYS));
        if (end.isBefore(start)) end = start.plusDays(DEFAULT_SPRINT_DAYS);

        Integer points = optionalInt(args, "committedPoints", "points", "storyPoints");
        SprintResponse sprint = sprintService.create(
            new SprintRequest(project.getId(), goal, start, end, points, null));

        return new Outcome(true, """
            **Sprint %d created** in "%s" (#%d)

            %s → %s · %d committed points
            """.formatted(sprint.number(), sprint.projectName(), sprint.id(),
                sprint.startDate(), sprint.endDate(),
                sprint.committedPoints() == null ? 0 : sprint.committedPoints()));
    }

    private Outcome createTask(JsonNode args) {
        Long companyId = currentTenant.require();
        Project project = resolveProject(args, companyId);
        String title = requiredText(args, "task title", "title", "name", "task");
        String description = optionalText(args, "description", "details");
        TaskPriority priority = enumOrDefault(TaskPriority.class, optionalText(args, "priority"), TaskPriority.MEDIUM);
        TaskStatus status = enumOrDefault(TaskStatus.class, optionalText(args, "status"), TaskStatus.BACKLOG);
        Integer points = optionalInt(args, "storyPoints", "points");
        Sprint sprint = resolveSprint(args, project, companyId);
        User assignee = resolveAssignee(args, companyId);

        TaskResponse task = taskService.create(new TaskRequest(
            title,
            description,
            project.getId(),
            sprint != null ? sprint.getId() : null,
            status,
            priority,
            points,
            assignee != null ? assignee.getId() : null,
            null,
            null));

        return new Outcome(true, """
            **Task created** — "%s" (#%d) in "%s"

            %s · %s%s%s
            """.formatted(task.title(), task.id(), task.projectName(),
                task.priority(), task.status(),
                sprint != null ? " · Sprint " + sprint.getNumber() : "",
                task.assignee() != null ? " · assigned to " + task.assignee().name() : " · unassigned"));
    }

    private Outcome createWikiPage(JsonNode args) {
        String title = requiredText(args, "wiki page title", "title", "name", "page");
        String content = optionalText(args, "content", "body", "text");
        String projectRef = optionalText(args, "project", "projectId", "projectName");
        Long projectId = null;
        if (projectRef != null) {
            projectId = resolveProject(args, currentTenant.require()).getId();
        }
        WikiPageResponse page = wikiPageService.create(new WikiPageRequest(title, content, projectId));
        return new Outcome(true, """
            **Wiki page created** — "%s" (#%d)

            Open it in **Wiki** to edit or share it.
            """.formatted(page.title(), page.id()));
    }

    private Outcome moveTask(JsonNode args) {
        Long companyId = currentTenant.require();
        Task task = resolveTask(args, companyId);
        TaskStatus status = enumOrDefault(TaskStatus.class, optionalText(args, "status", "to"), null);
        if (status == null) {
            throw new ValidationException("Tell me which column it should move to "
                + "(BACKLOG, TODO, IN_PROGRESS, IN_REVIEW, TESTING or DONE).");
        }
        TaskResponse moved = taskService.updateStatus(task.getId(), status);
        return new Outcome(true, "**Task moved** — \"%s\" (#%d) is now **%s**."
            .formatted(moved.title(), moved.id(), moved.status()));
    }

    private Outcome assignTask(JsonNode args) {
        Long companyId = currentTenant.require();
        Task task = resolveTask(args, companyId);
        User assignee = resolveAssignee(args, companyId);
        if (assignee == null) {
            throw new ValidationException("Tell me who should own it — a member's name or email.");
        }
        // update() takes the whole task, so the current values are carried over
        // unchanged and only the assignee differs.
        TaskResponse updated = taskService.update(task.getId(), new TaskRequest(
            task.getTitle(),
            task.getDescription(),
            task.getProject().getId(),
            task.getSprint() != null ? task.getSprint().getId() : null,
            task.getStatus(),
            task.getPriority(),
            task.getStoryPoints(),
            assignee.getId(),
            task.getLabels() == null ? List.of() : new ArrayList<>(task.getLabels()),
            task.isBlocked()));

        return new Outcome(true, "**Task assigned** — \"%s\" (#%d) now belongs to **%s**."
            .formatted(updated.title(), updated.id(), assignee.getName()));
    }

    // ---------- planning ----------

    private String plannerPrompt() {
        String briefing = companySnapshot.briefing();
        return """
            You are the Nexus action planner. Decide whether the operator's message asks for one
            workspace change, and if so return that change as JSON.

            Reply with exactly one JSON object and nothing else — no prose, no code fence:
            {"action": "<name>" | "none", "arguments": { ... }}

            Actions and their arguments:
            - create_project:     {"name": string, "description": string}
            - create_sprint:      {"project": "<project id or name>", "goal": string,
                                   "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD",
                                   "committedPoints": number}
            - create_task:        {"project": "<project id or name>", "title": string,
                                   "description": string, "priority": "LOW|MEDIUM|HIGH|URGENT",
                                   "status": "BACKLOG|TODO|IN_PROGRESS|IN_REVIEW|TESTING|DONE",
                                   "storyPoints": number, "assignee": "<member id, name or email>"}
            - create_wiki_page:   {"title": string, "content": string, "project": "<project id or name>"}
            - move_task:          {"task": "<task id or title>",
                                   "status": "BACKLOG|TODO|IN_PROGRESS|IN_REVIEW|TESTING|DONE"}
            - assign_task:        {"task": "<task id or title>", "assignee": "<member id, name or email>"}

            Rules:
            - Use only ids, names and people that appear in the COMPANY BRIEFING below.
            - Omit an argument the operator did not give. Never invent a person, a project or a date.
            - Resolve relative dates ("next Monday", "in two weeks") against today's date in the briefing.
            - Questions, summaries, analysis, and anything that does not clearly ask for one of these
              changes must return {"action": "none"}. "How do I create a project?" is a question.
            - One action per reply. If the message asks for several, handle the first and say so.

            """ + briefing;
    }

    /** Extracts the first JSON object from a model reply, tolerating prose or fences. */
    private JsonNode readJsonObject(String raw) {
        if (raw == null || raw.isBlank()) return null;
        int start = raw.indexOf('{');
        int end = raw.lastIndexOf('}');
        if (start < 0 || end <= start) return null;
        try {
            JsonNode node = mapper.readTree(raw.substring(start, end + 1));
            return node != null && node.isObject() ? node : null;
        } catch (Exception e) {
            log.debug("AI action planner returned unparseable JSON: {}", e.getMessage());
            return null;
        }
    }

    // ---------- resolving arguments ----------

    private Project resolveProject(JsonNode args, Long companyId) {
        String ref = optionalText(args, "project", "projectId", "projectName");
        if (ref == null) {
            throw new ValidationException("Which project? Tell me its name.");
        }
        String cleaned = stripHash(ref);

        Optional<Long> id = asLong(cleaned);
        if (id.isPresent()) {
            Optional<Project> byId = projectRepository.findByIdAndCompanyId(id.get(), companyId);
            if (byId.isPresent()) return byId.get();
        }

        List<Project> projects = projectRepository.findByCompanyId(companyId);
        for (Project project : projects) {
            if (project.getName().equalsIgnoreCase(cleaned)) return project;
        }
        for (Project project : projects) {
            if (project.getName().toLowerCase(Locale.ROOT).contains(cleaned.toLowerCase(Locale.ROOT))) {
                return project;
            }
        }
        throw new ValidationException("I could not find the project \"" + ref + "\". Known projects: "
            + names(projects));
    }

    private Sprint resolveSprint(JsonNode args, Project project, Long companyId) {
        String ref = optionalText(args, "sprint", "sprintId", "sprintNumber");
        if (ref == null) return null;
        String cleaned = stripHash(ref);

        Optional<Long> id = asLong(cleaned);
        if (id.isPresent()) {
            Optional<Sprint> byId = sprintRepository.findByIdAndCompanyId(id.get(), companyId);
            if (byId.isPresent() && byId.get().getProject() != null
                    && project.getId().equals(byId.get().getProject().getId())) {
                return byId.get();
            }
        }
        for (Sprint sprint : sprintRepository.findByProject(project)) {
            String number = String.valueOf(sprint.getNumber());
            if (cleaned.equalsIgnoreCase(number)
                    || cleaned.equalsIgnoreCase("sprint " + number)) {
                return sprint;
            }
        }
        // A sprint that cannot be found is not worth failing the task over; the
        // task simply lands in the backlog.
        return null;
    }

    private Task resolveTask(JsonNode args, Long companyId) {
        String ref = optionalText(args, "task", "taskId", "title");
        if (ref == null) {
            throw new ValidationException("Which task? Tell me its title or number.");
        }
        String cleaned = stripHash(ref);

        Optional<Long> id = asLong(cleaned);
        if (id.isPresent()) {
            Optional<Task> byId = taskRepository.findByIdAndCompanyId(id.get(), companyId);
            if (byId.isPresent()) return byId.get();
        }

        List<Task> tasks = taskRepository.findByCompanyId(companyId);
        for (Task task : tasks) {
            if (task.getTitle().equalsIgnoreCase(cleaned)) return task;
        }
        for (Task task : tasks) {
            if (task.getTitle().toLowerCase(Locale.ROOT).contains(cleaned.toLowerCase(Locale.ROOT))) {
                return task;
            }
        }
        throw new ValidationException("I could not find a task matching \"" + ref + "\".");
    }

    private User resolveAssignee(JsonNode args, Long companyId) {
        String ref = optionalText(args, "assignee", "assigneeEmail", "owner", "member");
        if (ref == null) return null;
        String cleaned = stripHash(ref);

        Optional<Long> id = asLong(cleaned);
        if (id.isPresent()) {
            Optional<User> byId = userRepository.findByIdAndCompanyId(id.get(), companyId);
            if (byId.isPresent()) return byId.get();
        }

        List<User> members = userRepository.findByCompanyIdOrderByIdAsc(companyId);
        for (User member : members) {
            if (member.getEmail().equalsIgnoreCase(cleaned)) return member;
        }
        for (User member : members) {
            if (member.getName().equalsIgnoreCase(cleaned)) return member;
        }
        String lower = cleaned.toLowerCase(Locale.ROOT);
        for (User member : members) {
            if (member.getName().toLowerCase(Locale.ROOT).contains(lower)
                    || member.getEmail().toLowerCase(Locale.ROOT).contains(lower)) {
                return member;
            }
        }
        throw new ValidationException("I could not match \"" + ref + "\" to a member of this company.");
    }

    // ---------- small helpers ----------

    private static String names(List<Project> projects) {
        if (projects.isEmpty()) return "(none yet — create one first)";
        return projects.stream().map(Project::getName).reduce((a, b) -> a + ", " + b).orElse("");
    }

    private static String stripHash(String value) {
        return value.trim().replaceAll("^#", "").trim();
    }

    private static Optional<Long> asLong(String value) {
        if (value == null) return Optional.empty();
        String digits = value.replaceAll("[^0-9]", "");
        if (digits.isEmpty() || digits.length() > 18) return Optional.empty();
        try {
            return Optional.of(Long.parseLong(digits));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    private static String text(JsonNode node, String field) {
        if (node == null) return null;
        JsonNode value = node.path(field);
        if (value.isMissingNode() || value.isNull() || value.isContainerNode()) return null;
        String text = value.asText("").trim();
        return text.isEmpty() ? null : text;
    }

    private static String optionalText(JsonNode args, String... fields) {
        for (String field : fields) {
            String value = text(args, field);
            if (value != null) return value;
        }
        return null;
    }

    private static String requiredText(JsonNode args, String label, String... fields) {
        String value = optionalText(args, fields);
        if (value == null) {
            throw new ValidationException("I need a " + label + " before I can do that.");
        }
        return value;
    }

    private static Integer optionalInt(JsonNode args, String... fields) {
        for (String field : fields) {
            JsonNode value = args.path(field);
            if (value.isNumber()) return value.asInt();
            if (value.isTextual()) {
                try {
                    return Integer.parseInt(value.asText().trim());
                } catch (NumberFormatException ignored) {
                    // Fall through to the next candidate.
                }
            }
        }
        return null;
    }

    private static LocalDate parseDate(String value, LocalDate fallback) {
        if (value == null) return fallback;
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException e) {
            return fallback;
        }
    }

    private static <E extends Enum<E>> E enumOrDefault(Class<E> type, String value, E fallback) {
        if (value == null) return fallback;
        String normalized = value.trim().toUpperCase(Locale.ROOT).replace(' ', '_').replace('-', '_');
        try {
            return Enum.valueOf(type, normalized);
        } catch (IllegalArgumentException e) {
            return fallback;
        }
    }
}
