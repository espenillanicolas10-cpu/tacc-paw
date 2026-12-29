---
name: paw-api-slice
description: >-
  Implements or updates a PAW backend API endpoint under apps/web/src/app/api/v1
  or /health using @paw/shared Zod contracts, 3-layer RBAC, atomic error
  handling, and mandatory Vitest integration tests. Use whenever adding,
  modifying, or auditing an API route, shared schema, or demo repository method
  in this repository.
---

# PAW API Slice Workflow

Follow this exact sequence for every `/api/v1/*` or `/health` endpoint change. Source of truth: `SPEC.md` Sections 2–4 and `GEMINI.md` Rules 1, 3, 4, 5, and 6.

## Steps

1. **Define shared contract in `packages/shared`**
   - Add/update request, query, and response Zod schemas in `packages/shared/src/schemas/<domain>.ts` (re-exported by `packages/shared/src/index.ts`).
   - Bound all arrays (`.max(...)`), strings, pagination params, and date/time ranges (`endTime > startTime` using numeric clock-seconds comparison, never raw string comparison).
   - Keep pure cross-schema helpers (such as `isSafePushEndpointUrl` in `packages/shared/src/schemas/url.ts`) in leaf modules so `packages/shared` never introduces circular imports.
   - If introducing a new capability, add its action to `RbacAction` in `packages/shared/src/rbac.ts` rather than hardcoding role checks inside routes or repositories.
   - Never duplicate DTO interfaces or string unions inside `apps/web`.

2. **Implement repository / service logic (`apps/web/src/lib/demo/*`)**
   - **Authorize before lookup:** Check global role/action permission (`can(actor, action, resource)`) before querying IDs so unauthorized callers receive `403` instead of a `404` existence oracle.
   - **Validate before mutating:** Run all Zod, business-rule, conflict, and column-level cue checks before modifying any record in-place (avoid partial writes on `403`, `409`, or `422`).
   - Throw typed `ApiHttpError(status, code, message, details)` using canonical codes from `SPEC.md` Section 3.2 (`VALIDATION_ERROR`, `UNAUTHENTICATED`, `ACCOUNT_PENDING_APPROVAL`, `ACCOUNT_SUSPENDED`, `FORBIDDEN_ROLE`, `FORBIDDEN_TEAM_SCOPE`, `NOT_FOUND`, `CONFLICT_DOUBLE_BOOKED`, `CONFLICT_BLOCKOUT_DATE`, `CONFLICT_DUPLICATE`, `CONFLICT_ACTIVE_SWAP`, `INVALID_STATE_TRANSITION`, `INVALID_CHORDPRO`, `INVALID_MEDIA_URL`, `RATE_LIMITED`).
   - Mirror PostgreSQL invariants (e.g., `ON DELETE SET NULL`, `service.status` lifecycle guards, hiding `draft`/`cancelled` services and private blockouts from `member`).

3. **Implement route handler (`apps/web/src/app/api/v1/**/route.ts`)**
   - Export `export const dynamic = 'force-dynamic';`.
   - Start with `const requestId = resolveRequestId(request);` and wrap the body in `try { ... } catch (error) { return handleRouteError(error, requestId); }`.
   - Run the guard chain in order: `requireAuth(request)` → `requireActiveStatus(session.actor)` → `assertCan(session.actor, action, resource)` (omit `requireActiveStatus` only on `GET /api/v1/me`, which must still deny `suspended` via `assertCan(session.actor, 'me:read')`).
   - Validate path UUIDs with `parseUuidParam(id)` (`apps/web/src/lib/api/params.ts`).
   - For endpoints allowing an empty optional JSON body (e.g., `POST /api/v1/templates/[id]/duplicate`), read `await request.text()` and default empty text to `{}` before `JSON.parse` (catching malformed JSON as `400 VALIDATION_ERROR`).
   - Return `jsonSuccess(data, schema, { status, requestId, meta })` (`apps/web/src/lib/api/response.ts`) so every response validates against `@paw/shared` and echoes `x-request-id`.

4. **Write mandatory Vitest integration test (`route.test.ts`)**
   - Co-locate `route.test.ts` beside `route.ts` and call `resetDemoStore()` in `beforeEach`.
   - Verify all five `GEMINI.md` Rule 3 requirements:
     1. HTTP status code and `content-type: application/json`
     2. Response body parses cleanly against its `@paw/shared` Zod response schema
     3. `x-request-id` header matches `meta.requestId` / `error.requestId` and honors incoming `x-request-id`
     4. Happy path behavior (including state mutations and invariants)
     5. Validation/error envelopes (`400`, `401`, `403 FORBIDDEN_ROLE` / `FORBIDDEN_TEAM_SCOPE` / `ACCOUNT_PENDING_APPROVAL`, `404`, `409`)

5. **Run verification gates (Windows PowerShell 5.1)**
   - Always use `npm.cmd` (never `npm` `.ps1` shims) and `;` with `$LASTEXITCODE` checks (never `&&`):
     ```powershell
     npm.cmd run lint; if ($LASTEXITCODE -eq 0) { npm.cmd run typecheck }; if ($LASTEXITCODE -eq 0) { npm.cmd test }
     ```
   - Before running `npm.cmd run build`, stop any running `next dev` daemon and clear `apps\web\.next` to prevent stale chunk errors; restart `npm.cmd run dev` afterwards if live preview is active.

## Pitfalls
- Never rely on broad search-and-replace edits when updating shared helpers or routes; verify every replacement count.
- Do not bypass `apps/web/src/lib/api/rate-limit.ts` on unauthenticated or notification-blast routes.
