# TACC Worship & Services (PAW) — Project & Architecture Rules

> **Source of Truth:** Always consult [SPEC.md](./SPEC.md) before modifying database schemas, API contracts, permissions, brand tokens, or vertical slice ordering.

## 1. Project Identity
- **App Name:** TACC Worship & Services (`PAW`)
- **Platform:** Installable cross-platform **PWA** (PC Desktop + Mobile iOS/Android)
- **Ministry Structure:**
  - **Music Team** (`music`): Musician *(Keys, Drums, Acoustic Guitar, Electric Guitar, Bass)* · Singer *(Worship Leader, Backup Vocalist)* · Dancer *(Choreo Lead, Dancer)*
  - **Production Team** (`production`): Tech *(FOH Sound, Lights, Camera & Livestream)* · Presentors *(Slides & Lyrics Operator)*
  - **Ushering Team** (`ushering`): Ushering *(Head Usher, Entrance & Greeter, Sanctuary & Seating, Offering & Communion)*
- **Core Workflows:** Service Scheduling & Rostering · Run-of-Show & Service Planning · Music & Rehearsal Hub
- **Stack:** Next.js App Router (TypeScript, Tailwind CSS) · Supabase (PostgreSQL, Auth, Storage, RLS) · Vercel · Web Push (VAPID) · Resend Email · Local Demo Mode (`NEXT_PUBLIC_DEMO_MODE=true`)

## 2. Non-Negotiable Architecture Rules

### Rule 1: Shared Schema Contract (All API I/O Uses `packages/shared`)
- Every `/api/v1/*` and `/health` **request body, query parameter, and response payload** MUST be validated and typed using Zod schemas exported from `@paw/shared` (`packages/shared`).
- Every endpoint MUST return one of the canonical envelopes from `@paw/shared`:
  - Success: `{ ok: true, data: T, meta: { requestId, ... } }`
  - Error: `{ ok: false, error: { code, message, details?, requestId } }`
- Every response MUST include the `x-request-id` HTTP header matching `meta.requestId` (or `error.requestId`).
- **Forbidden:** Duplicating DTO interfaces, enum string unions, or ad-hoc JSON response shapes inside `apps/web`.

### Rule 2: Migration-First Database Changes
- Every PostgreSQL change (enums, tables, columns, constraints, indexes, storage buckets, RLS policies, or helpers) MUST be introduced as a new sequential numbered migration file under `packages/db/supabase/migrations/NNNN_<snake_case_description>.sql`.
- **Forbidden:** Editing or deleting previously committed/applied migration files.
- Keep `packages/db/src/database.types.ts` in sync with migrations, and update `packages/db/supabase/seed.sql` when preloaded defaults change.

### Rule 3: Integration Tests for Every Endpoint
- Every Next.js Route Handler under `apps/web/src/app/health/route.ts` and `apps/web/src/app/api/v1/**/route.ts` MUST ship with a Vitest integration test (`route.test.ts`).
- Each endpoint test MUST verify:
  1. HTTP status code & JSON content type
  2. Response body conforms to its `@paw/shared` Zod response schema
  3. `x-request-id` header matches `meta.requestId` / `error.requestId` (and honors incoming `x-request-id`)
  4. Happy path behavior
  5. Validation / error envelope shape (`400`/`422`) and applicable RBAC/conflict rules (`401`/`403`/`409`)

### Rule 4: 3-Layer RBAC Defense-in-Depth
Enforce the 6-persona permission matrix (`pending_approval`, `member`, `music_lead`, `production_lead`, `ushering_lead`, `ministry_admin`) identically across:
1. **UI Layer:** Pure `can(actor, action, resource)` evaluator in `@paw/shared`
2. **API Layer:** Route guard chain `requireAuth()` → `requireActiveStatus()` → `assertCan()`
3. **Database Layer:** PostgreSQL Row-Level Security (RLS) policies in `packages/db/supabase/migrations/`

### Rule 5: Acyclic Monorepo Boundaries
```text
@paw/web  ──► @paw/shared
          ──► @paw/chord-engine
          ──► @paw/db
```
- Packages inside `packages/*` MUST stay framework-agnostic and MUST NEVER import from `apps/web` or introduce circular dependencies.
- Keep business rules (`rbac`, `conflicts`, `chat-formatter`, `chord-engine`) pure and unit-tested with Vitest.

### Rule 6: Brand, Offline & Demo Parity
- **Visual System (TACC Flame Torch):** Dark-first `#121214` charcoal, surface `#1A1A1E`, border `#2B2B31`, off-white `#F4F4F6`, Fiery Red `#E52521`, Vermilion Orange `#F15A24`, Warm Amber `#FBB03B`, Montserrat/Inter typography, plus Light Mode toggle. Keep `1x` logo clear space around `tacc Main LOGO.png`.
- **Offline Builds:** Avoid hard network fetches at build time; keep font variables offline-safe with system fallbacks.
- **Offline & Demo Parity:** Every feature slice MUST work cleanly in Local Demo Mode (`NEXT_PUBLIC_DEMO_MODE=true`) with the 3-tier role switcher and preserve offline Sunday caching compatibility (`/api/v1/offline/upcoming`).

## 3. Monorepo Layout
- `apps/web` (`@paw/web`) — Next.js App Router + Tailwind CSS PWA
- `packages/shared` (`@paw/shared`) — Zod schemas, enums, API envelopes, RBAC, conflict helpers, chat formatter
- `packages/chord-engine` (`@paw/chord-engine`) — Pure TS ChordPro parser, transposer, capo, Nashville numbers, Presentor lyrics extractor
- `packages/db` (`@paw/db`) — Supabase config, sequential SQL migrations, seed data, generated database types

## 4. Windows Tooling & Quality Gate
- **Windows PowerShell:** Execution policy blocks `.ps1` shims (`npm.ps1`, `npx.ps1`). Always run **`npm.cmd`** and **`npx.cmd`**.
- **Required Checks Before Every Commit:**
  ```powershell
  npm.cmd run lint
  npm.cmd run typecheck
  npm.cmd test
  npm.cmd run build
  ```
- Follow the ordered vertical slices in `SPEC.md` Section 5 (Slices 0–6). Do not skip ahead before the current slice passes its exit gate.
