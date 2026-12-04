# API & Service Communication Contracts

The browser-facing application is a Vite-built SPA on Vercel and sends application requests to a long-running Spring Boot Web Service on Render. The API owns business-data access; Supabase provides authentication and is the proposed PostgreSQL system of record, while Upstash Redis is a server-side coordination service.

## Service Catalog

| Service | Port | Category | Purpose |
|---|---:|---|---|
| Vercel `nexus-2-0` | HTTPS 443 | API Layer / frontend | Serves the compiled React SPA and static assets. |
| Nexus Spring Boot API (Render Web Service) | 8080 | API Layer / Business | Authenticates API calls, enforces application and tenant rules, owns JPA/Flyway access, and serves REST and WebSocket traffic. |
| Supabase Auth | HTTPS 443 | Infrastructure / Identity | Signs users in and issues access tokens verified by the API. |
| Supabase PostgreSQL | 5432 direct or pooler endpoint | Infrastructure / Data | Proposed primary store for Nexus business data; accessed by the API, not the browser. |
| Upstash Redis | TLS Redis endpoint, usually 6379 | Infrastructure / Coordination | Proposed managed Redis endpoint for backend pub/sub such as cross-instance whiteboard fan-out and suspension notices. |

The target is a Render-hosted Spring API, Supabase PostgreSQL for business data, and Upstash Redis for server-side coordination. This keeps the API on a host suited to a persistent Java process and WebSockets while Vercel remains the static frontend host.

## API Endpoints Inventory

The API has more than 30 endpoints. The table groups related routes by controller; it lists the main route families rather than every CRUD method. The Vercel frontend uses the API base URL configured at build time and sends the current Supabase access token as a Bearer token when Supabase Auth is enabled.

| Service | Method | Path | Request Type | Response Type |
|---|---|---|---|---|
| API / HealthController | GET | `/api/health` | None | Health status |
| API / AuthController | POST | `/api/auth/register`, `/login`, `/refresh`, `/password-reset-request` | JSON request DTOs | Auth/session or request status |
| API / UserController | GET, POST, PATCH, DELETE | `/api/users/**` | JSON, multipart avatar, path/query values | User DTOs, avatar bytes, status |
| API / TaskController | GET, POST, PUT, PATCH, DELETE | `/api/tasks/**` | Task DTOs, path/query values | Task DTOs or status |
| API / ProjectController | GET, POST, PUT, DELETE | `/api/projects/**` | Project DTOs, path/query values | Project DTOs or status |
| API / SprintController | GET, POST, PUT, PATCH, DELETE | `/api/sprints/**` | Sprint DTOs, path/query values | Sprint DTOs or status |
| API / WikiPageController | GET, POST, PATCH, DELETE | `/api/wiki/**` | Wiki DTOs, path/query values | Wiki DTOs or status |
| API / WhiteboardController | GET, POST, PATCH, DELETE | `/api/whiteboard/notes/**` | Note DTOs, path values | Note DTOs or status |
| API / ChatController | GET, POST, PATCH, DELETE | `/api/chat/**` | Channel/message DTOs, path/query values | Channel/message DTOs or status |
| API / MessageController | GET, POST, PATCH, DELETE | `/api/messages/**` | Message DTOs, path values | Message DTOs or status |
| API / NotificationController | GET, POST, PATCH, DELETE | `/api/notifications/**` | Notification DTOs, path values | Notification DTOs or status |
| API / AnalyticsController | GET | `/api/analytics/overview` | Query values | Analytics response DTO |
| API / CopilotController | POST | `/api/copilot/ask` | Prompt DTO | Copilot response DTO |
| API / AiController | GET, POST, DELETE | `/api/ai/**` | Conversation/question DTOs | JSON or server-sent events |
| API / SuperAdminController | GET, POST, PATCH | `/api/admin/companies/**`, `/api/admin/accounts`, `/api/admin/audit` | Admin DTOs and path/query values | Admin DTOs or status |
| API / OperatorController | GET, POST | `/api/admin/audit`, `/api/admin/admin-password-resets/**` | Query/path values and action DTOs | Audit/reset DTOs |
| API / AdminPasswordResetController | GET, POST | `/api/admin/password-resets/**` | Path values and action DTOs | Reset request DTOs or status |
| API / PushController | GET, POST, DELETE | `/api/push/**` | Subscription DTOs and path/query values | Public key, subscription DTO, or status |

The WebSocket endpoints `/ws/chat` and `/ws/whiteboard` are served by the Spring API and are not HTTP controller routes.

## Management & Observability Endpoints

| Service | Endpoint | Custom Metrics |
|---|---|---|
| Spring Boot API | `GET /api/health` | None identified; static process response, not a dependency check. |
| Spring Boot API | `GET /actuator/health` | Standard health contributors; anonymous details are hidden. |
| Spring Boot API | `GET /actuator/info` | No custom metrics identified. |

## DTOs & Contracts

Spring request/response DTOs define the public API boundary; JPA entities are backend-owned implementation details. Supabase Auth user IDs are linked to application users through the backend's `supabase_id` mapping. The API continues to return Nexus DTOs and does not expose database rows or Supabase service credentials.

The browser uses Supabase's public URL and anon key only for Auth. Its access token is sent to the API, which verifies it using Supabase JWKS and resolves the application user. No gateway aggregation DTOs or OpenAPI contract were identified in the inspected configuration.

## Communication Patterns

- **Browser to Vercel:** HTTPS for the SPA and static assets.
- **Browser to Spring API:** HTTPS REST calls and WebSocket connections. `VITE_API_URL` must include `/api`; `VITE_WS_URL` can override the derived WebSocket origin. The API's CORS allowlist must include the exact Vercel origin.
- **Browser to Supabase Auth:** The existing Supabase JS client signs in and refreshes the session using the public anon key. The browser does not connect to PostgreSQL or Redis directly.
- **API to Supabase PostgreSQL:** JDBC/JPA for application data and Flyway for migrations. Use a TLS-protected direct connection for the long-running API where the host supports it; otherwise use Supabase's session-mode pooler. Confirm the selected connection path and TLS options before cutover. Avoid transaction-pooling assumptions until validated against Flyway, JDBC, and the application's connection pool.
- **API to Upstash Redis:** Spring Data Redis/Lettuce speaks Redis over TLS using a server-only `REDIS_URL` TCP/TLS endpoint. The app currently uses Redis optionally for cross-instance pub/sub; keep data correctness independent of Redis availability. Do not configure the Upstash REST token in the frontend.
- **API authorization:** Spring Security accepts Bearer tokens; method/role checks and tenant-scoped service logic remain authoritative. A database move does not replace these controls. If browser-to-database access is ever added, require and test Supabase RLS policies first.
- **Resilience:** Redis is optional for single-instance whiteboard operation and related fan-out. Database connectivity is required for business-data requests. No circuit breaker or retry policy for database migration/cutover was identified; use bounded connection retries and explicit health checks rather than hiding connection failures.
- **No Vercel database functions:** Vercel is serving a static Vite build, not a Next.js API route. Keep the long-running Spring service as the only data-access backend, especially for WebSockets.

### Environment ownership

| Environment | Required values |
|---|---|
| Vercel build environment | `VITE_API_URL=https://<render-api-host>/api`; `VITE_SUPABASE_URL`; `VITE_SUPABASE_ANON_KEY`; optional `VITE_WS_URL`. All `VITE_*` values are public in the built JS. |
| Render API runtime | `DATABASE_URL` for Supabase PostgreSQL; `REDIS_URL` for Upstash Redis TLS endpoint; `NEXUS_SUPABASE_URL`; `NEXUS_SUPABASE_USE_JWKS=true`; `NEXUS_SUPABASE_SERVICE_ROLE_KEY` only if server-side Auth admin operations need it; `NEXUS_CORS_ALLOWED_ORIGINS` set to the Vercel origin; existing JWT secret if the built-in auth flow still needs it. |
| Supabase project | Auth URL/key configuration, allowed redirect URLs for the Vercel domains, PostgreSQL connection settings, backups, and schema/migration access. |
| Upstash database | TLS Redis endpoint and credential supplied only to the API runtime. |

Never put PostgreSQL passwords, Redis passwords/tokens, or Supabase service-role/secret keys in Vercel `VITE_*` variables, committed files, or browser code.

## Service Technology Matrix

| Service | Web | Data Access | Discovery | Gateway | Actuator | Cache / Coordination | Metrics |
|---|---|---|---|---|---|---|---|
| Vercel frontend | Vite + React SPA | Supabase Auth SDK only | Static configured URLs | No | No | No server cache | Vercel platform |
| Spring Boot API | Spring MVC + WebSocket | Spring Data JPA, Flyway; target Supabase PostgreSQL | Configured URLs | No | Health/info | Optional Redis pub/sub | Spring Actuator |
| Supabase Auth | Managed HTTPS API | Supabase identity store | Supabase project URL | No | Provider-managed | Session/token lifecycle | Provider-managed |
| Supabase PostgreSQL | PostgreSQL | JDBC/JPA from API | Configured connection URL | No | Provider-managed | No | Provider-managed |
| Upstash Redis | Redis protocol over TLS | Spring Data Redis client | Configured connection URL | No | Provider-managed | Pub/sub; optional transient data only | Provider-managed |

## Service Communication Sequence

<!-- mermaid-checked: every participant uses `participant Id as "Label"`, no \n in aliases/messages/notes, every alt/opt/loop closed by end, no `:` inside any alias -->
~~~mermaid
sequenceDiagram
    participant Browser as "User Browser"
    participant Vercel as "Vercel SPA"
    participant Auth as "Supabase Auth"
    participant Api as "Spring API on Render"
    participant Db as "Supabase PostgreSQL"
    participant Redis as "Upstash Redis"

    Browser->>Vercel: Load static application
    Vercel-->>Browser: HTML JavaScript and CSS
    Browser->>Auth: Sign in with public anon key
    Auth-->>Browser: Supabase access token
    Browser->>Api: HTTPS API request with Bearer token
    Api->>Auth: Verify token signature using JWKS
    Auth-->>Api: Verified claims and user subject
    Api->>Db: Resolve application user and read or update tenant data
    Db-->>Api: Application data
    opt Cross-instance whiteboard or suspension event
        Api-)Redis: Publish coordination event
        Redis-->>Api: Deliver event to subscribed API instances
    end
    Api-->>Browser: JSON or streaming response
~~~

## Recommended Connection and Migration Plan

1. **Confirm the target topology.** Use Vercel for the static frontend and a Render Web Service for the long-running Spring API. Make Supabase PostgreSQL the primary business database and Upstash Redis the managed Redis endpoint. Do not create a second direct frontend-to-database path.
2. **Prepare Supabase PostgreSQL.** Confirm project/region, connection mode, TLS, allowed network path, database size and extensions. Create/confirm the target schema and ensure existing Flyway migrations can run against the Supabase PostgreSQL version. Set up a restorable backup before import.
3. **Create a staging API service on Render.** Connect the repository, set the service root directory to `backend`, use the existing Dockerfile, and expose the injected `PORT` (the app defaults to 8080). Configure a staging `DATABASE_URL` and verify Flyway, Hibernate validation, health indicators, CRUD, and tenant-isolation tests before touching production data.
4. **Prepare Upstash separately.** Create the Redis database in a region close to the Render service. Use its Redis TLS connection URL as the Render runtime's server-only `REDIS_URL`; do not use `UPSTASH_REDIS_REST_TOKEN` in the SPA. Test publish/subscribe across two API instances if the feature requires cross-instance delivery.
5. **Verify identity and frontend settings.** Keep Supabase Auth on the intended Supabase project. Set Vercel's `VITE_SUPABASE_URL` and public anon key, `VITE_API_URL` to the Render API plus `/api`, and allowed redirect URLs in Supabase. Set Render's Supabase JWKS settings, server-side service key only if required, and exact Vercel origin in CORS.
6. **Plan and rehearse data migration.** Take a consistent backup of the current PostgreSQL database, restore/import into Supabase, run the migration/version checks, compare row counts and key invariants, verify sequences/large objects/extensions as applicable, and test restore/rollback. Avoid application dual-writes; use a controlled write freeze or a rehearsed replication/cutover procedure to prevent divergence.
7. **Cut over with a rollback window.** Pause writes if required, take the final source backup, complete the final sync, change the Render API service's `DATABASE_URL` to Supabase and `REDIS_URL` to Upstash, then redeploy/restart the service. Run health and authenticated smoke tests before directing normal traffic to the new data store.
8. **Verify production behavior.** Check login/token verification, tenant data reads/writes, Flyway status, WebSocket paths, whiteboard fan-out, Redis availability behavior, API logs, and Vercel browser network/CORS errors. Keep the old database intact and read-only through the agreed rollback window; retire it only after sign-off and a final backup.

Do not execute the production migration or change secrets until the target Supabase project, data migration window, rollback owner, and acceptable downtime are confirmed.
