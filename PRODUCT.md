# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are TACC Worship & Services volunteers, Team Leads, and Ministry Admins operating across desktop PCs and mobile phones (iOS/Android installable PWA):
- **Ministry Admins:** Manage onboarding approval queues, invites, global roles, customizable team positions, services, templates, and ministry-wide rosters.
- **Team Leads (Music, Production, Ushering):** Schedule and review rosters for their led team(s), maintain run-of-show cues for their team column(s), approve cross-team swaps, send team reminders, and manage songs/media (Music Lead).
- **Active Volunteers (multi-role members):** View upcoming assignments, confirm or decline with reasons, mark blockout dates, initiate/respond to 2-step peer-to-peer swaps, read transposed ChordPro charts and clean lyrics, and copy formatted lineups to group chats.
- **Pending Users:** Newly signed-up volunteers held at an approval gate until a Ministry Admin activates their account or they redeem a valid invite link.

## Product Purpose

TACC Worship & Services (`PAW`) unifies service scheduling, run-of-show service planning, and music/rehearsal coordination for one church ministry across three teams so leaders spend less time chasing spreadsheets and chat threads and volunteers arrive prepared on Sunday.

Success means every service roster is conflict-checked before Sunday, every team reads one live timeline with scoped cues, Presentors copy clean chord-free lyrics in one click, and the current Sunday lineup, run-of-show, and song charts remain readable even when sanctuary Wi-Fi drops.

## Positioning

Purpose-built around TACC's exact three-team ministry structure (**Music**, **Production**, **Ushering**) with 17 customizable default positions, 3-layer RBAC enforcement (UI, API, PostgreSQL RLS), column-scoped Run-of-Show cues, built-in ChordPro transposition/Capo/Nashville Numbers with Presentor lyrics extraction, and offline sanctuary caching—without requiring paid per-seat church planning SaaS.

## Operating Context

- **Cadence:** Sunday 1st Service, Sunday 2nd Service, Midweek Prayer & Worship, and special holiday/youth events with linked rehearsal call times.
- **Physical environments:** Bright daytime sanctuary and office planning desks (Light Mode) as well as dim stage wings, tech booths, and pre-service rehearsal rooms (Dark Mode).
- **Communication channels:** Messenger, Viber, and WhatsApp group chats (via 1-click formatted lineup copy), in-app inbox, Web Push (VAPID), and Resend email.
- **Reliability constraints:** Sanctuary Wi-Fi drops during live services, requiring IndexedDB caching of the upcoming 14-day snapshot (`/api/v1/offline/upcoming`).

## Capabilities and Constraints

- **Three ministry teams & 17 preloaded customizable positions:**
  - **Music Team** (`music`): Musician *(Keys, Drums, Acoustic Guitar, Electric Guitar, Bass)* · Singer *(Worship Leader, Backup Vocalist)* · Dancer *(Choreo Lead, Dancer)*
  - **Production Team** (`production`): Tech *(FOH Sound, Lights, Camera & Livestream)* · Presentors *(Slides & Lyrics Operator)*
  - **Ushering Team** (`ushering`): Ushering *(Head Usher, Entrance & Greeter, Sanctuary & Seating, Offering & Communion)*
- **Core workflows:** Service Scheduling & Rostering (blockouts, `409` double-booking/blockout warnings with explicit override, confirm/decline, 2-step swaps) · Run-of-Show & Service Planning (ordered timeline with auto-calculated timestamps, reusable Service Templates, per-team cues, print/PDF export) · Music & Rehearsal Hub (ChordPro transposer, Capo, Nashville Numbers, lyrics copy, YouTube/Spotify/Drive links, PDF charts).
- **Canonical terminology:** Keep `"Presentors"` / `"Presentor"` as the team/cue label across UI, API, and database schema.
- **Technical stack:** Next.js App Router (TypeScript, Tailwind CSS) · Supabase (PostgreSQL, Auth, Storage, RLS) · Vercel · Web Push (VAPID) · Resend Email · Local Demo Mode (`NEXT_PUBLIC_DEMO_MODE=true`) with 6-persona role switcher.
- **Live persistence status (undecided / pending):** PostgreSQL schema, migrations (`0000`–`0006`), RLS policies, and column guards are complete in `packages/db`; wiring live Supabase SSR Auth & DB query adapters for `NEXT_PUBLIC_DEMO_MODE=false` is still pending.
- **Build constraints:** Offline-safe builds (no hard network fetches at build time), shared `@paw/shared` Zod envelopes with `x-request-id`, migration-first DB changes, integration tests for every endpoint.

## Brand Commitments

- **Name:** TACC Worship & Services (`PAW` badge/subtitle).
- **Existing brand assets:** `Brandsheet.jpeg` (TACC Flame Torch identity guide) and `tacc Main LOGO.png` (primary logo mark; keep `1x` clear space across headers, splash screens, print views, and PWA icons).
- **Theme modes:** Dark-first charcoal (`#121214`) with a persistent Light Mode toggle (`#F4F4F6`) using Flame Torch accents (`#E52521`, `#F15A24`, `#FBB03B`).
- **Voice:** Clear, direct, calm ministry-operations language—avoid internal engineering labels (e.g. slice numbers) in user-facing UI.

## Evidence on Hand

- `SPEC.md` — Canonical monorepo, schema, API contract, RBAC matrix, and vertical slice specification.
- `GEMINI.md` — Architecture and engineering rules.
- `Brandsheet.jpeg` & `tacc Main LOGO.png` — Source brand guide and logo artwork (PWA icons generated in `apps/web/public/icons/` and `apps/web/public/tacc-logo.png`).
- `packages/db/supabase/seed.sql` & `apps/web/src/lib/demo/` — Deterministic Local Demo Mode dataset (3 teams, 17 positions, 10 demo profiles, 3 services, 3 songs with media links, 3 templates, sample swap & blockouts).
- **Absences not to fabricate:** No external testimonials, pricing tiers, church attendance metrics, or live production uptime claims exist; do not invent them.

## Product Principles

1. **Operational trust over speed shortcuts:** Destructive actions, unsaved drafts, and schedule conflicts must guard users from costly Sunday-morning mistakes.
2. **One live truth, scoped by team:** Show every volunteer the unified service timeline while letting each Team Lead edit only their own team's roster and cue lane.
3. **Offline-first for live sanctuary use:** Core Sunday schedules, run-of-show timelines, and chord charts must degrade gracefully when connectivity drops.
4. **Mobile parity without compromise:** Volunteers and leads check schedules and cues one-handed on phones before rehearsal; every primary workflow must be reachable and tappable on mobile.

## Accessibility & Inclusion

- Target **WCAG AA** (`>= 4.5:1` contrast for normal/small text, `>= 3:1` for large text) across **both** Dark Mode and Light Mode.
- Full keyboard navigation with visible `:focus-visible` outlines, semantic ARIA disclosure/dialog states, and screen-reader-readable alternatives for any icon or badge.
- Mobile touch targets `>= 44×44px` and form inputs `>= 16px` on mobile to prevent iOS Safari auto-zoom.
