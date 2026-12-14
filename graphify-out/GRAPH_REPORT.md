# Graph Report - lexus  (2026-12-08)

## Corpus Check
- Large corpus: 532 files · ~240,397 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 4784 nodes · 16443 edges · 189 communities (94 shown, 95 thin omitted)
- Extraction: 85% EXTRACTED · 15% INFERRED · 0% AMBIGUOUS · INFERRED: 2456 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Frontend API client
- Test scaffolding and mocks
- Nexus AI chat UI
- Frontend modals and dialogs
- Superadmin console UI
- Backend domain enums and errors
- Spring security configuration
- App routing and shell
- Device alerts and notifications
- AI engine and shared utilities
- Session principal and JWT
- JPA domain entities
- Messaging domain
- Database migrations
- HTTP rate-limit filters
- Chat and unread-count hooks
- Audit actions and platform environment
- Platform reports UI
- Platform reporting backend
- Tenant scoping
- Knowledge index entities
- Security and validation tests
- Admin accounts and password resets
- Chat channels domain
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80
- Community 81
- Community 82
- Community 83
- Community 84
- Community 85
- Community 86
- Community 87
- Community 88
- Community 89
- Community 90
- Community 91
- Community 93
- Community 94
- Community 95
- Community 96
- Community 97
- Community 98
- Community 99
- Community 100
- Community 101
- Community 102
- Community 103
- Community 104
- Community 106
- Community 107
- Community 109
- Community 110
- Community 111
- Community 112
- Community 114
- Community 115
- Community 116
- Community 117
- Community 118
- Community 122
- Community 123
- Community 125
- Community 126
- Community 127
- Community 129
- Community 130
- Community 132
- Community 133
- Community 134
- Community 135
- Community 137
- Community 138
- Community 139
- Community 140
- Community 141
- Community 142
- Community 143
- Community 144
- Community 145
- Community 146
- Community 147
- Community 148
- Community 149
- Community 150
- Community 151
- Community 152
- Community 153
- Community 154
- Community 155
- Community 157
- Community 158
- Community 159
- Community 161
- Community 180

## God Nodes (most connected - your core abstractions)
1. `User` - 261 edges
2. `UserRepository` - 142 edges
3. `useAppStore` - 98 edges
4. `Project` - 91 edges
5. `UserRole` - 91 edges
6. `CurrentTenant` - 89 edges
7. `apiErrorMessage()` - 88 edges
8. `Company` - 77 edges
9. `Task` - 73 edges
10. `ChatChannel` - 68 edges

## Surprising Connections (you probably didn't know these)
- `Railway backend deployment` --references--> `SecurityConfig`  [INFERRED]
  frontend/README.md → backend/src/main/java/com/nexus/backend/config/SecurityConfig.java
- `Operations troubleshooting table` --references--> `SecurityConfig`  [INFERRED]
  OPERATIONS.md → backend/src/main/java/com/nexus/backend/config/SecurityConfig.java
- `Admin-provisioned accounts` --references--> `JwtAuthenticationFilter`  [INFERRED]
  frontend/README.md → backend/src/main/java/com/nexus/backend/security/JwtAuthenticationFilter.java
- `Web Push notification setup` --conceptually_related_to--> `JwtAuthenticationFilter`  [INFERRED]
  OPERATIONS.md → backend/src/main/java/com/nexus/backend/security/JwtAuthenticationFilter.java
- `Cross-tenant super admin surface` --conceptually_related_to--> `PlatformBulkService`  [INFERRED]
  docs/MULTI_TENANCY.md → backend/src/main/java/com/nexus/backend/service/PlatformBulkService.java

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Nexus live deployment stack** — frontend_readme_nexus_platform, docker_compose_local_stack, _github_workflows_ci [INFERRED 0.75]

## Communities (189 total, 95 thin omitted)

### Community 0 - "Frontend API client"
Cohesion: 0.05
Nodes (112): apiArchiveNotification(), apiBroadcastMessage(), apiCreateProject(), apiCreateSprint(), apiCreateTask(), apiCreateWhiteboardNote(), apiCreateWikiPage(), apiDeleteMessage() (+104 more)

### Community 1 - "Test scaffolding and mocks"
Cohesion: 0.03
Nodes (95): App(), AdminRequests(), answer(), CompanyAdminTools(), submit(), fields, OneTimePassword(), Reissue() (+87 more)

### Community 2 - "Nexus AI chat UI"
Cohesion: 0.03
Nodes (3): AiKnowledgeStatusResponse, DuplicateEmailException, ValidationException

### Community 3 - "Frontend modals and dialogs"
Cohesion: 0.03
Nodes (100): AiConversation, AiConversationDetail, AiKnowledgeStatus, AiMessage, AiReindexResult, AiSource, AiStreamHandlers, apiAiKnowledgeStatus() (+92 more)

### Community 4 - "Superadmin console UI"
Cohesion: 0.04
Nodes (9): Message, User, AuthResponse, LoginRequest, UserResponse, Identity, ProvisionedUser, SocketPrincipalResolverSuspensionTest (+1 more)

### Community 5 - "Backend domain enums and errors"
Cohesion: 0.05
Nodes (62): ComposeMessageModal(), handleClose(), handleSubmit(), reset(), created, MessageModal(), EditProjectModal(), Props (+54 more)

### Community 6 - "Spring security configuration"
Cohesion: 0.06
Nodes (6): StatusRequestValidationTest, MustChangePasswordFilterTest, SuspendedCompanyFilterTest, ChatServiceTest, CompanySuspensionServiceTest, SuperAdminBootstrapTest

### Community 7 - "App routing and shell"
Cohesion: 0.09
Nodes (10): UserRole, ADMIN, DEVELOPER, MANAGER, MEMBER, SUPER_ADMIN, VIEWER, UserRepository (+2 more)

### Community 8 - "Device alerts and notifications"
Cohesion: 0.05
Nodes (64): emitAlert(), onNotification(), ApiNotificationish, FakeAudio, FakeNotification, instances, plays, popups (+56 more)

### Community 9 - "AI engine and shared utilities"
Cohesion: 0.09
Nodes (23): SecurityConfig, SupabaseProperties, JwtAuthenticationFilter, SessionAuthenticator, SupabaseTokenVerifier, AdminAccountService, AuditService, AvatarService (+15 more)

### Community 10 - "Session principal and JWT"
Cohesion: 0.06
Nodes (7): ProjectRequest, ProjectResponse, AiActionService, Outcome, AdminSession, TwoCompanyIsolationTest, PlatformBulkTest

### Community 11 - "JPA domain entities"
Cohesion: 0.06
Nodes (12): ChatSocketHandler, JsonSerializer<>, Client, MessageWindow, ChatEvent, ChatChannelMemberRepository, ChatChannelRepository, CompanySocketCloser (+4 more)

### Community 12 - "Messaging domain"
Cohesion: 0.07
Nodes (11): AiRateLimitFilter, Window, ApiBodySizeFilter, AuthRateLimitFilter, Window, GlobalRateLimitFilter, Window, SecurityHeadersFilter (+3 more)

### Community 13 - "Database migrations"
Cohesion: 0.06
Nodes (53): Admin, Analytics, AppRoutes(), AppShell, Backlog, Board, ChatPage, Help (+45 more)

### Community 14 - "HTTP rate-limit filters"
Cohesion: 0.06
Nodes (12): Category, AI, MENTIONS, PROJECTS, SYSTEM, TASKS, Notification, NotificationResponse (+4 more)

### Community 15 - "Chat and unread-count hooks"
Cohesion: 0.04
Nodes (22): Task, TaskPriority, HIGH, LOW, MEDIUM, URGENT, TaskStatus, BACKLOG (+14 more)

### Community 16 - "Audit actions and platform environment"
Cohesion: 0.05
Nodes (57): idx_password_reset_requests_status, password_reset_requests, uq_password_reset_requests_pending, user_avatars, ux_users_employee_code, idx_tasks_blocked, ai_conversations, ai_messages (+49 more)

### Community 17 - "Platform reports UI"
Cohesion: 0.08
Nodes (5): PushSubscription, Keys, PushSubscriptionRequest, PushSubscriptionService, PushSubscriptionServiceTest

### Community 18 - "Platform reporting backend"
Cohesion: 0.06
Nodes (57): AcceptInvitation, useUnreadCount(), onEvent(), onStatus(), refresh(), apiChatChannels(), apiChatCreateChannel(), apiChatDeleteChannel() (+49 more)

### Community 19 - "Tenant scoping"
Cohesion: 0.06
Nodes (15): KnowledgeSourceType, PROJECT, SPRINT, TASK, WHITEBOARD_NOTE, WIKI_PAGE, WhiteboardNoteRepository, Chunker (+7 more)

### Community 20 - "Knowledge index entities"
Cohesion: 0.10
Nodes (15): ResourceNotFoundException, ProjectRepository, SprintRepository, TaskRepository, WikiPageRepository, ActivityEvents, CompanySnapshot, AnalyticsService (+7 more)

### Community 21 - "Security and validation tests"
Cohesion: 0.06
Nodes (10): AuditEntryResponse, ChatMessageRequest, MessageResponse, ChatController, PresenceResponse, UpdateTopicRequest, HealthController, MessageController (+2 more)

### Community 22 - "Admin accounts and password resets"
Cohesion: 0.11
Nodes (5): TaskRequest, TaskResponse, RolePolicy, TaskAssignmentPolicyTest, ProjectTaskServiceTest

### Community 23 - "Chat channels domain"
Cohesion: 0.05
Nodes (7): Sprint, SprintStatus, ACTIVE, COMPLETED, PLANNED, SprintResponse, SprintStatusRequest

### Community 24 - "Community 24"
Cohesion: 0.07
Nodes (17): CompanyStatistics, CountPoint, Event, EventPage, Filters, PlatformReports, PlatformStatistics, RoleCount (+9 more)

### Community 25 - "Community 25"
Cohesion: 0.08
Nodes (6): PasswordResetRequest, ResetRequestStatus, DISMISSED, PENDING, RESOLVED, PasswordResetResponse

### Community 26 - "Community 26"
Cohesion: 0.09
Nodes (41): DirectoryExport(), run(), downloadRows(), CompanyStatistics(), PlatformReports(), get, ActivityHeatmap(), ChartFrame() (+33 more)

### Community 27 - "Community 27"
Cohesion: 0.07
Nodes (9): ChatSocketConfig, ActivityTrackingConfig, HandlerInterceptor, WebMvcConfigurer, CompanySuspensionConfig, JpaAuditingConfig, MaintenanceConfig, SessionHandshake (+1 more)

### Community 28 - "Community 28"
Cohesion: 0.11
Nodes (10): AddCompanyAdminRequest, CompanyDetailResponse, CreatedCompanyResponse, CreatedUserResponse, CreateUserRequest, UpdateCompanyRequest, AdminPasswordResetController, AnalyticsController (+2 more)

### Community 29 - "Community 29"
Cohesion: 0.09
Nodes (6): Perspective, PlatformSessionService, Preview, SessionRow, PlatformSessionController, SessionRevocationTest

### Community 30 - "Community 30"
Cohesion: 0.07
Nodes (17): CodedErrorResponse, ErrorResponse, GlobalExceptionHandler, AiEngineException, Kind, AUTH, INVALID_REQUEST, NOT_CONFIGURED (+9 more)

### Community 31 - "Community 31"
Cohesion: 0.08
Nodes (10): Accept, Claim, CompanyInvitationRepository, CompanyRepository, CustomUserDetailsService, EmployeeCodeService, InvitationAcceptanceService, OperatorInvitationService (+2 more)

### Community 32 - "Community 32"
Cohesion: 0.05
Nodes (11): Project, ProjectHealth, AT_RISK, OFF_TRACK, ON_TRACK, ProjectStatus, ACTIVE, ARCHIVED (+3 more)

### Community 33 - "Community 33"
Cohesion: 0.08
Nodes (7): AccessScope, ADMIN, PRIVATE, WORKSPACE, KnowledgeChunk, Entry, Scored

### Community 34 - "Community 34"
Cohesion: 0.16
Nodes (5): MessageBroadcastRequest, MessageRequest, MessageRepository, MessageService, MessageServiceTest

### Community 36 - "Community 36"
Cohesion: 0.12
Nodes (3): AiMessageRepository, KnowledgeChunkRepository, SocketPrincipalResolver

### Community 38 - "Community 38"
Cohesion: 0.07
Nodes (6): WikiPageResponse, WorkspaceManage, WorkspaceWrite, SprintController, TaskController, WikiPageController

### Community 39 - "Community 39"
Cohesion: 0.12
Nodes (6): PasswordVerification, MATCH, NO_MATCH, UNAVAILABLE, SupabaseAdminClient, SupabaseAdminClientTest

### Community 40 - "Community 40"
Cohesion: 0.13
Nodes (5): JwtUtil, SessionService, JwtAuthenticationFilterTokenVersionTest, JwtUtilTokenVersionTest, CompatSpikeTest

### Community 41 - "Community 41"
Cohesion: 0.09
Nodes (4): NexusUserPrincipal, Access, Outcome, SocketHandshakeGateTest

### Community 43 - "Community 43"
Cohesion: 0.14
Nodes (3): ChatMessage, ChatMessageResponse, com.fasterxml.jackson.core.type.TypeReference<LinkedHashMap<String, List<Long>>>

### Community 45 - "Community 45"
Cohesion: 0.11
Nodes (5): ApiAuthenticationEntryPoint, ApiBodySizeFilterTest, GlobalRateLimitFilterTest, SecurityHeadersFilterTest, ApiAuthenticationEntryPointTest

### Community 46 - "Community 46"
Cohesion: 0.09
Nodes (6): ChatBroadcaster, AuditLogResponse, InvitationMailer, KnowledgeChangeEvent, KnowledgeSyncListener, SuperAdminBootstrap

### Community 47 - "Community 47"
Cohesion: 0.15
Nodes (4): WhiteboardEvent, WhiteboardBroadcaster, Client, TenantFanOutIsolationTest

### Community 48 - "Community 48"
Cohesion: 0.08
Nodes (27): name, private, type, version, autoprefixer, chart.js, clsx, @fontsource/inter (+19 more)

### Community 50 - "Community 50"
Cohesion: 0.14
Nodes (6): AdminAccountResponse, CompanyAdminResponse, Page, PlatformDirectoryService, Summary, PlatformDirectoryController

### Community 55 - "Community 55"
Cohesion: 0.14
Nodes (20): AlertToast(), AlertToasts(), renderToasts(), AppShell(), pageLabel(), adminNavItem, iconByPath, allItems (+12 more)

### Community 56 - "Community 56"
Cohesion: 0.11
Nodes (7): Authentication and session handling, Optional integrations gated by configuration, Tenant isolation model, TenantArchitectureTest, Row-level tenant isolation, Tenant-aware schema migrations, Cross-tenant super admin surface

### Community 57 - "Community 57"
Cohesion: 0.13
Nodes (6): ChatChannel, Type, DM, PRIVATE, PUBLIC, ChatChannelRequest

### Community 60 - "Community 60"
Cohesion: 0.08
Nodes (25): AuditAction, ADMIN_CREDENTIALS_REISSUED, COMPANY_CREATED, COMPANY_DELETED, COMPANY_INVITATION_CREATED, COMPANY_INVITATION_DELIVERY_FAILED, COMPANY_INVITATION_REVOKED, COMPANY_LOGOUT (+17 more)

### Community 61 - "Community 61"
Cohesion: 0.14
Nodes (6): AiConversationDetailResponse, AiConversationResponse, AiMessageResponse, AiSourceResponse, ConversationService, RegeneratePlan

### Community 62 - "Community 62"
Cohesion: 0.11
Nodes (4): LastAttempt, PushSelfCheckResponse, UserAvatarRepository, UserAvatarEndpointTest

### Community 63 - "Community 63"
Cohesion: 0.13
Nodes (8): Mode, IMMEDIATE, OFF, SCHEDULED, PlatformSettingsService, Settings, StaleSettingsException, PlatformSettingsController

### Community 64 - "Community 64"
Cohesion: 0.09
Nodes (4): AiMessage, AiRole, ASSISTANT, USER

### Community 68 - "Community 68"
Cohesion: 0.26
Nodes (3): ChatChannelResponse, ReactionEvent, ChatService

### Community 69 - "Community 69"
Cohesion: 0.17
Nodes (4): AiAskRequest, AiReindexResponse, PermissionService, AiController

### Community 71 - "Community 71"
Cohesion: 0.09
Nodes (22): aliases, components, hooks, lib, ui, utils, iconLibrary, menuAccent (+14 more)

### Community 76 - "Community 76"
Cohesion: 0.19
Nodes (6): PlatformBulkService, RoleChange, CompanyDeletion, CompanySelection, PlatformBulkController, RoleChanges

### Community 77 - "Community 77"
Cohesion: 0.09
Nodes (22): dependencies, axios, chart.js, class-variance-authority, clsx, cn, @fontsource/inter, @fontsource-variable/dm-sans (+14 more)

### Community 78 - "Community 78"
Cohesion: 0.16
Nodes (17): Props, Size, sizeClass, cache, CacheEntry, clearAvatarCache(), flushPendingRevoke(), forgetAvatar() (+9 more)

### Community 79 - "Community 79"
Cohesion: 0.22
Nodes (3): PromptBuilder, RetrievedContext, PromptBuilderTest

### Community 80 - "Community 80"
Cohesion: 0.10
Nodes (20): compilerOptions, allowArbitraryExtensions, allowImportingTsExtensions, erasableSyntaxOnly, jsx, lib, module, moduleDetection (+12 more)

### Community 81 - "Community 81"
Cohesion: 0.22
Nodes (18): check_backup_and_migration(), check_identity_hygiene(), check_seed_accounts(), checksum_of(), die(), load_config(), main(), note() (+10 more)

### Community 83 - "Community 83"
Cohesion: 0.19
Nodes (3): Candidate, RetrievalService, RetrievalServiceTest

### Community 84 - "Community 84"
Cohesion: 0.14
Nodes (6): PushUnsubscribeRequest, WhiteboardNoteRequest, WhiteboardNoteResponse, WhiteboardNoteUpdateRequest, PushController, WhiteboardController

### Community 85 - "Community 85"
Cohesion: 0.19
Nodes (3): AiEngine, AiAnswer, AiService

### Community 86 - "Community 86"
Cohesion: 0.11
Nodes (14): SPA shell, Railway backend deployment, Nexus AI assistant (RAG at /ai), Nexus workspace platform, Admin-provisioned accounts, Nexus technology stack, Vite React template notes, Turning on Nexus AI (OPENAI_API_KEY) (+6 more)

### Community 91 - "Community 91"
Cohesion: 0.16
Nodes (9): Button(), buttonVariants, DialogContent(), DialogFooter(), DialogOverlay(), DialogPortal(), class-variance-authority, cn (+1 more)

### Community 93 - "Community 93"
Cohesion: 0.17
Nodes (4): CompanyInvitation, Create, Issued, OperatorInvitationController

### Community 94 - "Community 94"
Cohesion: 0.12
Nodes (17): devDependencies, autoprefixer, jsdom, oxlint, postcss, tailwindcss, @tailwindcss/postcss, @testing-library/dom (+9 more)

### Community 95 - "Community 95"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, erasableSyntaxOnly, lib, module, moduleDetection, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 96 - "Community 96"
Cohesion: 0.20
Nodes (13): bcryptjs, ws, client, [directory, databaseUrl, migrations], java, mismatches, checkSchema(), configurePgTypes() (+5 more)

### Community 99 - "Community 99"
Cohesion: 0.20
Nodes (12): CookieConsent(), analyticsConfigured, ConsentValue, DOMAIN, getAnalyticsConsent(), initAnalytics(), loadAnalytics(), SCRIPT_SRC (+4 more)

### Community 100 - "Community 100"
Cohesion: 0.21
Nodes (3): PushSubscriptionRepository, KeyPairState, WebPushSender

### Community 101 - "Community 101"
Cohesion: 0.19
Nodes (10): AccountPreview(), Fields(), Item, Preview, Profile, sections, SupportWorkspace(), text() (+2 more)

### Community 102 - "Community 102"
Cohesion: 0.22
Nodes (13): Task, buildPersonalBrief(), buildWorkspaceBrief(), FocusRow(), greetingForHour(), Home(), isInFlight(), plural() (+5 more)

### Community 103 - "Community 103"
Cohesion: 0.13
Nodes (11): file, fingerprint, fs, { generateKeyPairSync }, jwk, path, privateB64, { privateKey, publicKey } (+3 more)

### Community 109 - "Community 109"
Cohesion: 0.14
Nodes (9): APP, CONFIGS, FE_CONFIG, FRONTEND, REACT_404, Rewrite, ROOT_CONFIG, STATIC_404 (+1 more)

### Community 111 - "Community 111"
Cohesion: 0.36
Nodes (9): LegalPage(), Section(), CONTACT_EMAIL, EFFECTIVE_DATE, GOVERNING_LAW, OPERATOR, SITE_ORIGIN, Privacy() (+1 more)

### Community 115 - "Community 115"
Cohesion: 0.21
Nodes (8): Calendar, buildMonthGrid(), Calendar(), monthNames, pad(), projectColors, toISODate(), weekdayLabels

### Community 117 - "Community 117"
Cohesion: 0.18
Nodes (9): Outcome, ACCEPTED, GONE, NOT_SENT, REFUSED, UNREACHABLE, UNSENDABLE, PushAttempt (+1 more)

### Community 123 - "Community 123"
Cohesion: 0.40
Nodes (4): AuditLogRepository, PasswordResetRequestRepository, OperatorService, OperatorServiceTest

### Community 127 - "Community 127"
Cohesion: 0.33
Nodes (3): AuthController, PasswordResetRequestBody, RefreshRequest

### Community 129 - "Community 129"
Cohesion: 0.25
Nodes (6): Role, ADMIN, DEVELOPER, MANAGER, MEMBER, VIEWER

### Community 132 - "Community 132"
Cohesion: 0.25
Nodes (7): jsonwebtoken, pg, engines, node, name, private, type

### Community 133 - "Community 133"
Cohesion: 0.29
Nodes (7): scripts, build, build:analyze, dev, lint, preview, test

### Community 134 - "Community 134"
Cohesion: 0.29
Nodes (6): buildCommand, headers, installCommand, outputDirectory, rewrites, version

### Community 135 - "Community 135"
Cohesion: 0.33
Nodes (5): TaskType, EPIC, STORY, SUBTASK, TASK

### Community 140 - "Community 140"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 146 - "Community 146"
Cohesion: 0.40
Nodes (4): Markdown(), MarkdownProps, react-markdown, remark-gfm

### Community 147 - "Community 147"
Cohesion: 0.40
Nodes (4): compilerOptions, paths, files, references

### Community 148 - "Community 148"
Cohesion: 0.40
Nodes (4): buildCommand, headers, outputDirectory, rewrites

### Community 149 - "Community 149"
Cohesion: 0.40
Nodes (4): Postgres backup and restore, Vercel frontend and Railway backend topology, Web Push notification setup, Operations troubleshooting table

### Community 150 - "Community 150"
Cohesion: 0.40
Nodes (5): dependencies, bcryptjs, jsonwebtoken, pg, ws

## Ambiguous Edges - Review These
- `README.md` → `icons.svg`  [AMBIGUOUS]
  frontend/public/icons.svg · relation: conceptually_related_to

## Knowledge Gaps
- **128 isolated node(s):** `com.nexus:backend`, `USER`, `ASSISTANT`, `USER_CREATED`, `USER_DELETED` (+123 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1047 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **95 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `User` connect `Superadmin console UI` to `Nexus AI chat UI`, `Spring security configuration`, `App routing and shell`, `Community 136`, `AI engine and shared utilities`, `Session principal and JWT`, `JPA domain entities`, `HTTP rate-limit filters`, `Chat and unread-count hooks`, `Community 142`, `Platform reports UI`, `Community 144`, `Knowledge index entities`, `Security and validation tests`, `Admin accounts and password resets`, `Community 25`, `Community 27`, `Community 28`, `Community 29`, `Community 31`, `Community 34`, `Community 35`, `Community 36`, `Community 40`, `Community 43`, `Community 44`, `Community 46`, `Community 52`, `Community 57`, `Community 58`, `Community 59`, `Community 61`, `Community 62`, `Community 65`, `Community 66`, `Community 68`, `Community 69`, `Community 73`, `Community 82`, `Community 83`, `Community 87`, `Community 97`, `Community 98`, `Community 106`, `Community 112`, `Community 114`, `Community 118`, `Community 121`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **What connects `com.nexus:backend`, `USER`, `ASSISTANT` to the rest of the system?**
  _128 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Frontend API client` be split into smaller, more focused modules?**
  _Cohesion score 0.04583512237011593 - nodes in this community are weakly interconnected._
- **Why does `UserRepository` connect `App routing and shell` to `Nexus AI chat UI`, `Superadmin console UI`, `Spring security configuration`, `AI engine and shared utilities`, `Session principal and JWT`, `JPA domain entities`, `Community 142`, `HTTP rate-limit filters`, `Community 144`, `Platform reports UI`, `Knowledge index entities`, `Admin accounts and password resets`, `Community 27`, `Community 28`, `Community 31`, `Community 34`, `Community 35`, `Community 36`, `Community 46`, `Community 52`, `Community 58`, `Community 61`, `Community 62`, `Community 66`, `Community 68`, `Community 69`, `Community 73`, `Community 76`, `Community 82`, `Community 83`, `Community 100`, `Community 106`, `Community 114`, `Community 116`, `Community 121`, `Community 123`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Should `Test scaffolding and mocks` be split into smaller, more focused modules?**
  _Cohesion score 0.03428571428571429 - nodes in this community are weakly interconnected._
- **Why does `Task` connect `Chat and unread-count hooks` to `Community 32`, `Nexus AI chat UI`, `Superadmin console UI`, `Community 36`, `App routing and shell`, `Session principal and JWT`, `HTTP rate-limit filters`, `Tenant scoping`, `Knowledge index entities`, `Community 87`, `Chat channels domain`, `Admin accounts and password resets`, `Community 59`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `README.md` and `icons.svg`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._