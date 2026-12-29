---
name: paw-client-screen
description: >-
  Connects, builds, or hardens a Next.js App Router client screen, workspace,
  or modal in apps/web against PAW /api/v1/* endpoints using apiFetch,
  @paw/shared schemas, explicit loading/error/offline/auth states, accessible
  dialogs, and TACC dual-mode tokens. Use whenever wiring or updating UI
  components that call backend APIs in this repository.
---

# PAW Client Screen Workflow

Follow this checklist whenever connecting or hardening an `apps/web` page, workspace component, or dialog.

## Steps

1. **Fetch exclusively through `apiFetch` and `@paw/shared` schemas**
   - Import `apiFetch` from `@/lib/api/client` (`apps/web/src/lib/api/client.ts`) and pass the endpoint's `@paw/shared` Zod response schema (e.g., `servicesListResponseSchema`, `deleteResourceResponseSchema`).
   - Never cast `await res.json()` ad-hoc, never leave `catch` blocks swallowing errors, and always inspect `!res.ok` on every mutation (including toggles, reorders, cancels, and deletes).
   - Surface `res.message` (plus `res.details?.[0]?.message` for validation errors) in `role="alert"` banners or inline modal errors without closing the form or wiping user input.

2. **Model explicit async & offline states**
   - Track `loadState: 'loading' | 'ready' | 'error'` (plus `'not_found' | 'forbidden'` on `[id]` detail pages), `loadError: string | null`, and `partialWarning: string | null` for parallel secondary fetches.
   - Render animated skeleton placeholders during initial `'loading'` (never flash empty states before data resolves).
   - Pass `{ silent: true }` on post-mutation refreshes so cards/tables do not flash back to skeletons after save, duplicate, or delete.
   - Render `role="alert"` error cards with a **`Retry`** button when initial loading fails (and `Back to ...` links on detail/print pages).
   - For Sunday-critical views (`services`, `services/[id]`, `run-of-show`, `print`, `songs`), when `res.networkError` is `true`, fall back to `loadOfflineSnapshot()` from `@/lib/offline/db` and show an amber offline notice.
   - Skip unnecessary lead/admin secondary fetches (e.g., `/templates`, `/songs`) for read-only `member` users.

3. **Align auth gates and RBAC with `@paw/shared`**
   - Let `AppProvider` + `AppShell` handle global auth gates (`loading`, `pending_approval`, `suspended`, `UNAUTHENTICATED`, profile fetch error + `Retry`). Ensure child components return early cleanly when `!actor || actor.status !== 'active'`.
   - Gate UI actions via `can(actor, action, resource)`. Always pass `{ teamId }` for team-scoped actions (`service:publish`, `notification:send_service`, `swap:lead_review`, `assignment:manage`, `member_position:manage`):
     ```ts
     const canPublish = actor
       ? actor.role === 'ministry_admin' ||
         actor.ledTeamIds.some((teamId) => can(actor, 'service:publish', { teamId }))
       : false;
     ```

4. **Enforce operational safety, accessibility & TACC design standard**
   - Wrap every modal, slide-over drawer, and mobile sheet with `useDialogBehavior` (`@/lib/ui/useDialogBehavior`) plus `role="dialog" aria-modal="true"`: traps `Tab`, locks body scroll, handles `Escape`, and restores focus to the trigger.
   - Guard destructive actions (`Delete`, `Apply (Replace)`) with inline two-step confirmations (`Cancel` / `Keep Existing` auto-focused + red `Confirm ...`).
   - Handle `409 CONFLICT_BLOCKOUT_DATE` and `CONFLICT_DOUBLE_BOOKED` responses with a dedicated override modal (`allowConflictOverride: true`).
   - Use `noValidate` forms with visible `<label htmlFor>` elements and inline field validation.
   - Follow `DESIGN.md` dual-mode AA tokens (`--tacc-amber-text`, `--tacc-accent-text`, `--tacc-danger-text`, `text-emerald-800 dark:text-emerald-300`), `tabular-nums` on clocks/dates/counts, `>= 12px` (`text-xs`) text floor, `min-h-11 md:min-h-9` touch targets, `text-base md:text-sm` form controls (preventing iOS zoom), and no developer slice kickers (`"Slice N · ..."`).

5. **Verify quality gates and live flows**
   - Run on Windows PowerShell 5.1:
     ```powershell
     npm.cmd run lint; if ($LASTEXITCODE -eq 0) { npm.cmd run typecheck }; if ($LASTEXITCODE -eq 0) { npm.cmd test }
     ```
   - Stop any running `next dev` daemon, remove `apps\web\.next`, run `npm.cmd run build`, then restart `npm.cmd run dev`.
   - Verify live in the browser across:
     - Desktop `1440×900` (Dark Mode + Light Mode)
     - Mobile `390×844` (zero horizontal overflow, stacked controls without overlap)
     - Inline validation errors, two-step destructive confirm/cancel, `Escape` dialog dismissal, and error recovery on invalid IDs
     - Demo personas (`Ministry Admin`, relevant Team Lead, `Member`, `Pending User`)
     - `0` console errors and `0` unexpected HTTP `>= 400` responses
   - When running live Impeccable CLI checks on Windows (`detect` / `measure`), set `$env:PUPPETEER_EXECUTABLE_PATH = 'C:\Program Files\Google\Chrome\Application\chrome.exe'` first (App Control blocks Puppeteer's cached Chromium DLL).
