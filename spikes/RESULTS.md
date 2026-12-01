# Phase 1 spike results (2026-12-01)

Throwaway code. Verdict on Vercel serverless: **not decided**, the deployed tests have not run.

## Run again

    npm ci
    node --test

`java/CompatSpikeTest.java`: copy into a scratch copy of `backend/`, point it at an empty
throwaway Postgres, and run with `-Dspikes.dir=<this folder>` and
`-Dspikes.db=postgresql://probe@127.0.0.1:<port>/probe`. It is not part of the backend build.

## Proven locally (Node 22.12, Java 21, Postgres 16)

| Spike | Result |
|---|---|
| JWT, both directions | Works with 32, 48 and 64 byte secrets |
| BCrypt, both directions | Java `$2a$10` verifies in Node, Node `$2b$10` verifies in Java |
| Schema guard | Node reproduces Flyway checksums for all 22 migrations, refuses a wrong version |
| LocalDateTime JSON | 4 sample values identical (default Jackson mapper) |
| int8 ids | Parsed as numbers, unsafe integers throw |
| Tenant context | AsyncLocalStorage holds across awaits and timers |
| WebSocket handshake | Plain `ws` accepts `?token=` access tokens, rejects missing, invalid, refresh, expired |

## Corrections to the plan

- **JWT algorithm:** the plan pins HS256. Java picks HS256, HS384 or HS512 from the secret
  length. Node must pick the same way (`javaAlgorithm` in `lib.mjs`), or tokens fail.
- **Event listeners** see the emitter's tenant, not the registrar's. Queued work must carry
  the company id explicitly and throw without it.

## Vercel documentation (read 2026-12-01)

- WebSockets: available on all plans, no GA or beta label found. A connection is pinned to one
  instance, a reconnect may reach another, and it closes at the maximum duration. Shared state
  needs an external store such as Redis. https://vercel.com/docs/functions/websockets
- Max duration: Hobby 300 s; Pro 800 s generally available, 1800 s in beta.
- Cron: Hobby once per day only. Java refreshes the AI index every 5 minutes.
- Request body 4.5 MB by default. Node 22, 24 and 26 offered.
- Hobby commercial-use terms: not verified.

## Frontend finding

`chatSocket.ts` and `whiteboardSocket.ts` reconnect with backoff but reload nothing on
reconnect, so events sent during the gap are lost. On Vercel every connection ends at the
duration limit, so reload-on-reconnect is required.

## Not run

| Spike | Needs |
|---|---|
| WebSockets across two instances | Vercel project and Redis |
| SSE streaming | Vercel deployment |
| Cold start | Vercel deployment |
| Database connections under load | Hosted Postgres with a pooler |
| Web Push to a real browser | Deployed site and VAPID keys |
| Timezone of timestamps Node writes | A write test against Java-written rows |
