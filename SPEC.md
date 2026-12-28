# TACC Worship & Services (PAW) — Technical Specification

> **Status:** Draft for Review (Pre-Slice 0)  
> **App Name:** TACC Worship & Services *(badge/subtitle: `PAW`)*  
> **Delivery Target:** Installable Cross-Platform PWA (PC Desktop + Mobile iOS/Android)  
> **Primary Stack:** Next.js (App Router, TypeScript, Tailwind CSS) · Supabase (PostgreSQL, Auth, Storage, RLS) · Vercel (`$0/mo` free tier) · Web Push (VAPID) · Resend Email · Local Demo Mode  
> **Local Runtime:** Windows (`node v26.13.1`, `npm.cmd 11.20.0`, `git 2.56.1`) using **native npm workspaces** (use `npm.cmd` in PowerShell where `.ps1` shims are blocked).

---

## Overview & TACC Brand Design Tokens

**TACC Worship & Services (PAW)** unifies scheduling, run-of-show service planning, and music/rehearsal coordination for the ministry's three teams:
- **Music Team** (`music`): **Musician** *(Keys, Drums, Acoustic Guitar, Electric Guitar, Bass)* · **Singer** *(Worship Leader, Backup Vocalist)* · **Dancer** *(Choreo Lead, Dancer)*
- **Production Team** (`production`): **Tech** *(FOH Sound, Lights, Camera & Livestream)* · **Presentors** *(Slides & Lyrics Operator)*
- **Ushering Team** (`ushering`): **Ushering** *(Head Usher, Entrance & Greeter, Sanctuary & Seating, Offering & Communion)*

### Visual Identity (from `Brandsheet.jpeg` & `tacc Main LOGO.png`)

| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--tacc-charcoal` | `#121214` | Primary dark-first app background |
| `--tacc-surface` | `#1A1A1E` | Card & drawer surface (dark mode) |
| `--tacc-border` | `#2B2B31` | Subtle dividers and input borders (dark mode) |
| `--tacc-offwhite` | `#F4F4F6` | Primary dark-mode foreground / light-mode background |
| `--tacc-red` | `#E52521` | Fiery Red — primary brand accent, destructive states, active flame highlights |
| `--tacc-orange` | `#F15A24` | Vermilion Orange — primary buttons, focus rings, key active badges |
| `--tacc-amber` | `#FBB03B` | Warm Amber — warnings, conflict badges, pending swaps, rehearsal callouts |
| `--tacc-gradient-flame` | `linear-gradient(135deg, #E52521 0%, #F15A24 55%, #FBB03B 100%)` | Hero accents, active nav indicator, brand splash |
| `--font-display` | `'Montserrat', sans-serif` | Headings, service titles, page headers, wordmark |
| `--font-sans` | `'Inter', sans-serif` | Body copy, tables, schedules, chord UI controls |
| `--font-mono` | `'JetBrains Mono', ui-monospace, monospace` | Monospaced ChordPro charts, BPM, timestamps |

- **Theme Modes:** Dark-first (`#121214`) with a persistent Light Mode toggle (`#F4F4F6` ground, `#FFFFFF` cards, `#121214` text).
- **Brand Clear Space:** Maintain `1x` exclusion zone around `tacc Main LOGO.png` across splash screens, sidebar header, print headers, and generated PWA icons (`192x192`, `512x512`, `maskable`, `apple-touch-icon`).
- **Offline Capability:** Service Worker caches the app shell; IndexedDB caches `/api/v1/offline/upcoming?days=14` so Sunday lineups, chords, lyrics, and run-of-show render even if sanctuary Wi-Fi drops.
- **Local Demo / Seed Mode:** When `NEXT_PUBLIC_DEMO_MODE=true` (or before Supabase keys are configured), all `/api/v1/*` routes and UI views run against a deterministic in-memory/IndexedDB seed adapter featuring an instant **3-tier Role Switcher** (*Ministry Admin*, *Music Lead*, *Production Lead*, *Ushering Lead*, *Member*, *Pending User*).

---

## 1. Monorepo Layout

Native **npm workspaces** (`"workspaces": ["apps/*", "packages/*"]`) with zero global tool requirements.

```text
PAW/
├── Brandsheet.jpeg                    # Existing TACC Flame Torch brand guide
├── tacc Main LOGO.png                 # Existing primary logo mark
├── SPEC.md                            # This canonical specification
├── package.json                       # Root workspace config & orchestration scripts
├── tsconfig.base.json                 # Shared strict TypeScript compiler options
├── .env.example                       # Environment variable template (Supabase, VAPID, Resend, Demo)
├── .gitignore
│
├── apps/
│   └── web/                           # @paw/web — Next.js App Router + Tailwind CSS PWA
│       ├── package.json
│       ├── next.config.ts
│       ├── tsconfig.json
│       ├── tailwind.config.ts
│       ├── postcss.config.mjs
│       ├── public/
│       │   ├── manifest.webmanifest   # PWA manifest (name, theme_color #121214, icons, shortcuts)
│       │   ├── sw.js                  # Service Worker (shell cache + offline nav + Web Push handler)
│       │   └── icons/                 # Generated from tacc Main LOGO.png (192, 512, maskable, apple)
│       └── src/
│           ├── app/
│           │   ├── layout.tsx         # Montserrat + Inter fonts, ThemeProvider, DemoSwitcher, SW register
│           │   ├── globals.css        # TACC CSS variables, dark/light tokens, @media print stylesheet
│           │   ├── (auth)/
│           │   │   ├── login/page.tsx
│           │   │   ├── signup/page.tsx
│           │   │   ├── invite/[token]/page.tsx
│           │   │   └── pending/page.tsx
│           │   ├── (app)/
│           │   │   ├── layout.tsx     # Authenticated shell (desktop sidebar + mobile bottom nav)
│           │   │   ├── page.tsx       # Dashboard (my next service, pending confirmations/swaps, quick copy)
│           │   │   ├── services/
│           │   │   │   ├── page.tsx   # Multi-service calendar & list
│           │   │   │   └── [id]/
│           │   │   │       ├── page.tsx         # Service detail: Roster Matrix + Run-of-Show + Conflicts
│           │   │   │       └── print/page.tsx   # Print/PDF-optimized Run-of-Show & Lineup view
│           │   │   ├── songs/
│           │   │   │   ├── page.tsx   # Song library (search, key/BPM/tag filters)
│           │   │   │   ├── new/page.tsx
│           │   │   │   └── [id]/page.tsx        # ChordPro transposer, Capo/Nashville, Copy Lyrics, Media
│           │   │   ├── availability/page.tsx    # Blockout dates & swap requests inbox/outbox
│           │   │   ├── templates/page.tsx       # Reusable Service Templates CRUD
│           │   │   ├── team/page.tsx            # Member directory, positions CRUD, invites & approval queue
│           │   │   └── notifications/page.tsx   # In-app notification center + Web Push toggle
│           │   └── api/v1/
│           │       ├── me/route.ts
│           │       ├── me/preferences/route.ts
│           │       ├── auth/accept-invite/route.ts
│           │       ├── teams/route.ts
│           │       ├── positions/route.ts
│           │       ├── positions/[id]/route.ts
│           │       ├── members/route.ts
│           │       ├── members/[id]/approve/route.ts
│           │       ├── members/[id]/reject/route.ts
│           │       ├── members/[id]/roles/route.ts
│           │       ├── members/[id]/positions/route.ts
│           │       ├── invites/route.ts
│           │       ├── invites/[id]/route.ts
│           │       ├── services/route.ts
│           │       ├── services/[id]/route.ts
│           │       ├── services/[id]/conflicts/route.ts
│           │       ├── services/[id]/assignments/route.ts
│           │       ├── services/[id]/share-text/route.ts
│           │       ├── services/[id]/notify/route.ts
│           │       ├── services/[id]/run-of-show/route.ts
│           │       ├── services/[id]/run-of-show/reorder/route.ts
│           │       ├── services/[id]/apply-template/route.ts
│           │       ├── assignments/[id]/route.ts
│           │       ├── assignments/[id]/respond/route.ts
│           │       ├── blockouts/route.ts
│           │       ├── blockouts/[id]/route.ts
│           │       ├── swaps/route.ts
│           │       ├── swaps/[id]/peer-respond/route.ts
│           │       ├── swaps/[id]/lead-review/route.ts
│           │       ├── swaps/[id]/cancel/route.ts
│           │       ├── run-of-show/[itemId]/route.ts
│           │       ├── templates/route.ts
│           │       ├── templates/[id]/route.ts
│           │       ├── songs/route.ts
│           │       ├── songs/[id]/route.ts
│           │       ├── songs/[id]/lyrics/route.ts
│           │       ├── songs/[id]/media/route.ts
│           │       ├── songs/[id]/media/[mediaId]/route.ts
│           │       ├── songs/[id]/pdf-upload-url/route.ts
│           │       ├── songs/[id]/pdf-download-url/route.ts
│           │       ├── notifications/route.ts
│           │       ├── notifications/mark-read/route.ts
│           │       ├── push/subscribe/route.ts
│           │       └── offline/upcoming/route.ts
│           ├── components/
│           │   ├── ui/                # Button, Card, Dialog, Badge, Tabs, Toast, Select, Skeleton
│           │   ├── layout/            # AppShell, Sidebar, BottomNav, ThemeToggle, DemoRoleSwitcher
│           │   ├── scheduling/        # RosterMatrix, ConflictBadge, SwapDialog, ShareLineupButton
│           │   ├── run-of-show/       # TimelineTable, CueCell, TemplatePicker, PrintHeader
│           │   └── music/             # ChordChartViewer, KeyControlBar, LyricsCopyButton, MediaEmbeds
│           └── lib/
│               ├── auth/              # Session extraction, requireAuth, requireActiveStatus, assertCan
│               ├── api/               # Response builders, error mapping, request-id middleware
│               ├── supabase/          # browser.ts, server.ts, admin.ts
│               ├── demo/              # In-memory/local seed repository matching Supabase interface
│               ├── offline/           # IndexedDB snapshot store & sync hook
│               └── notifications/     # web-push.ts (VAPID), resend.ts (email templates)
│
└── packages/
    ├── shared/                        # @paw/shared — Pure TS contracts, RBAC & formatters
    │   ├── package.json
    │   ├── tsconfig.json
    │   └── src/
    │       ├── index.ts
    │       ├── enums.ts               # Mirror of the 10 PostgreSQL enums
    │       ├── api-envelope.ts        # ApiSuccess<T>, ApiErrorResponse, ApiErrorCode helpers
    │       ├── schemas/               # Zod schemas per domain (auth, teams, services, songs, etc.)
    │       ├── rbac.ts                # Pure can(actor, action, resource) permission evaluator
    │       ├── conflicts.ts           # Double-booking & blockout conflict computation helpers
    │       ├── chat-formatter.ts      # 1-click Messenger / Viber / WhatsApp lineup formatter
    │       └── __tests__/             # Vitest suites (rbac, schemas, chat-formatter)
    │
    ├── chord-engine/                  # @paw/chord-engine — Pure TS ChordPro parser & transposer
    │   ├── package.json
    │   ├── tsconfig.json
    │   └── src/
    │       ├── index.ts
    │       ├── parser.ts              # ChordPro tokenizer (sections, directives, [Chords] inline)
    │       ├── transpose.ts           # Chromatic transposition, slash chords, sharp/flat preference
    │       ├── capo.ts                # Suggested capo fret & sounding-vs-played key helper
    │       ├── nashville.ts           # Chord-to-Nashville Number System converter (1, 2m, 4, 5, 6m)
    │       ├── lyrics.ts              # Clean "Lyrics Only" extractor for Presentors
    │       └── __tests__/             # Vitest suites
    │
    └── db/                            # @paw/db — Supabase migrations, RLS, seed & generated types
        ├── package.json
        ├── tsconfig.json
        ├── supabase/
        │   ├── config.toml
        │   ├── migrations/
        │   │   ├── 0001_enums_and_core.sql
        │   │   ├── 0002_scheduling_and_swaps.sql
        │   │   ├── 0003_songs_and_run_of_show.sql
        │   │   ├── 0004_notifications_and_indexes.sql
        │   │   └── 0005_rls_policies.sql
        │   └── seed.sql               # 3 teams, 17 default positions, 3 templates, demo songs
        └── src/
            ├── index.ts
            └── database.types.ts      # Generated Supabase TypeScript types
```

### Workspace Dependency Graph (Acyclic)

```text
@paw/web  ──► @paw/shared
          ──► @paw/chord-engine
          ──► @paw/db
```

### Root `package.json` Scripts

| Script | Command (run with `npm.cmd` on Windows PS) | Purpose |
| :--- | :--- | :--- |
| `dev` | `npm.cmd run dev -w @paw/web` | Start Next.js PWA dev server |
| `build` | `npm.cmd run build -w @paw/web` | Build production Next.js PWA bundle |
| `start` | `npm.cmd run start -w @paw/web` | Serve production build locally |
| `typecheck` | `npm.cmd run typecheck --workspaces --if-present` | Run `tsc --noEmit` across all workspaces |
| `test` | `npm.cmd run test --workspaces --if-present` | Run Vitest suites in `@paw/shared` & `@paw/chord-engine` |
| `lint` | `npm.cmd run lint -w @paw/web` | ESLint check for `@paw/web` |
| `db:seed` | `npm.cmd run db:seed -w @paw/db` | Apply Supabase seed SQL (when connected) |
| `db:types` | `npm.cmd run db:types -w @paw/db` | Regenerate `database.types.ts` from Supabase |

---

## 2. Database Schema & Indexes (PostgreSQL / Supabase)

### Entity Relationship Summary

```mermaid
erDiagram
  PROFILES ||--o{ TEAM_LEADS : leads
  TEAMS ||--o{ TEAM_LEADS : has
  TEAMS ||--o{ POSITIONS : defines
  PROFILES ||--o{ MEMBER_POSITIONS : holds
  POSITIONS ||--o{ MEMBER_POSITIONS : assigned_to
  PROFILES ||--o{ INVITES : creates
  SERVICE_TEMPLATES ||--o{ SERVICE_TEMPLATE_ITEMS : contains
  SERVICE_TEMPLATES ||--o{ SERVICES : seeds
  SERVICES ||--o{ SERVICE_ASSIGNMENTS : rosters
  POSITIONS ||--o{ SERVICE_ASSIGNMENTS : fills
  PROFILES ||--o{ SERVICE_ASSIGNMENTS : serves
  PROFILES ||--o{ BLOCKOUT_DATES : marks
  SERVICE_ASSIGNMENTS ||--o{ SWAP_REQUESTS : swapped_via
  SERVICES ||--o{ RUN_OF_SHOW_ITEMS : schedules
  SONGS ||--o{ RUN_OF_SHOW_ITEMS : linked_in
  SONGS ||--o{ SONG_MEDIA_LINKS : attaches
  PROFILES ||--o{ NOTIFICATIONS : receives
  PROFILES ||--o{ PUSH_SUBSCRIPTIONS : registers
```

### 2.1 PostgreSQL Enums (10)

```sql
-- 0001_enums_and_core.sql
CREATE TYPE ministry_role AS ENUM ('ministry_admin', 'team_lead', 'member');
CREATE TYPE account_status AS ENUM ('pending_approval', 'active', 'suspended');
CREATE TYPE team_slug AS ENUM ('music', 'production', 'ushering');
CREATE TYPE service_status AS ENUM ('draft', 'published', 'completed', 'cancelled');
CREATE TYPE assignment_status AS ENUM ('pending', 'confirmed', 'declined', 'swap_requested');
CREATE TYPE swap_status AS ENUM ('pending_peer', 'pending_lead', 'approved', 'rejected', 'cancelled');
CREATE TYPE run_item_type AS ENUM ('song', 'segment', 'header');
CREATE TYPE media_provider AS ENUM ('youtube', 'spotify', 'google_drive', 'pdf_upload', 'other');
CREATE TYPE media_category AS ENUM ('rehearsal_audio', 'dance_choreo', 'reference_track', 'chord_pdf', 'other');
CREATE TYPE notification_type AS ENUM (
  'assignment_created',
  'assignment_updated',
  'assignment_declined',
  'swap_requested',
  'swap_peer_accepted',
  'swap_peer_declined',
  'swap_lead_approved',
  'swap_lead_rejected',
  'member_pending_approval',
  'member_approved',
  'service_reminder'
);
```

### 2.2 Tables & Constraints (17)

#### Core Identity, Teams & Positions (`0001_enums_and_core.sql`)

```sql
CREATE TABLE profiles (
  id              uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email           text NOT NULL UNIQUE,
  full_name       text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone           text,
  avatar_url      text,
  role            ministry_role NOT NULL DEFAULT 'member',
  status          account_status NOT NULL DEFAULT 'pending_approval',
  preferred_theme text NOT NULL DEFAULT 'dark' CHECK (preferred_theme IN ('dark', 'light')),
  email_alerts    boolean NOT NULL DEFAULT true,
  push_alerts     boolean NOT NULL DEFAULT true,
  approved_by     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE invites (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token           text NOT NULL UNIQUE,
  email           text,
  assigned_role   ministry_role NOT NULL DEFAULT 'member',
  notes           text,
  created_by      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expires_at      timestamptz NOT NULL,
  used_by         uuid REFERENCES profiles(id) ON DELETE SET NULL,
  used_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);

CREATE TABLE teams (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            team_slug NOT NULL UNIQUE,
  name            text NOT NULL UNIQUE,
  description     text,
  sort_order      integer NOT NULL DEFAULT 0,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE team_leads (
  team_id         uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  profile_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  assigned_by     uuid REFERENCES profiles(id) ON DELETE SET NULL,
  assigned_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, profile_id)
);

CREATE TABLE positions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id         uuid NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  category        text NOT NULL,       -- e.g., 'Musician', 'Singer', 'Dancer', 'Tech', 'Presentors', 'Ushering'
  name            text NOT NULL,       -- e.g., 'Keys', 'FOH Sound', 'Slides & Lyrics Operator'
  sort_order      integer NOT NULL DEFAULT 0,
  is_active       boolean NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, category, name)
);

CREATE TABLE member_positions (
  profile_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  position_id     uuid NOT NULL REFERENCES positions(id) ON DELETE CASCADE,
  is_primary      boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, position_id)
);
```

#### Scheduling, Templates, Blockouts & Swaps (`0002_scheduling_and_swaps.sql`)

```sql
CREATE TABLE service_templates (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name            text NOT NULL UNIQUE,
  description     text,
  default_start   time,
  created_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE service_template_items (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id       uuid NOT NULL REFERENCES service_templates(id) ON DELETE CASCADE,
  sort_order        integer NOT NULL,
  item_type         run_item_type NOT NULL DEFAULT 'segment',
  title             text NOT NULL,
  duration_seconds  integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  assignee_label    text,
  cue_music         text,
  cue_tech          text,
  cue_presentor     text,
  cue_usher         text,
  UNIQUE (template_id, sort_order)
);

CREATE TABLE services (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title             text NOT NULL,
  service_type      text NOT NULL DEFAULT 'Sunday Service',
  service_date      date NOT NULL,
  start_time        time NOT NULL,
  end_time          time,
  location          text NOT NULL DEFAULT 'Main Sanctuary',
  rehearsal_at      timestamptz,
  rehearsal_notes   text,
  theme_notes       text,
  status            service_status NOT NULL DEFAULT 'draft',
  template_id       uuid REFERENCES service_templates(id) ON DELETE SET NULL,
  created_by        uuid REFERENCES profiles(id) ON DELETE SET NULL,
  published_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time IS NULL OR end_time > start_time)
);

CREATE TABLE service_assignments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id        uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  position_id       uuid NOT NULL REFERENCES positions(id) ON DELETE RESTRICT,
  profile_id        uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status            assignment_status NOT NULL DEFAULT 'pending',
  notes             text,
  decline_reason    text,
  conflict_override boolean NOT NULL DEFAULT false,
  assigned_by       uuid REFERENCES profiles(id) ON DELETE SET NULL,
  responded_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (service_id, position_id, profile_id)
);

CREATE TABLE blockout_dates (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  start_date      date NOT NULL,
  end_date        date NOT NULL,
  reason          text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE TABLE swap_requests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id     uuid NOT NULL REFERENCES service_assignments(id) ON DELETE CASCADE,
  requester_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  target_profile_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status            swap_status NOT NULL DEFAULT 'pending_peer',
  reason            text,
  peer_note         text,
  peer_responded_at timestamptz,
  lead_reviewer_id  uuid REFERENCES profiles(id) ON DELETE SET NULL,
  lead_note         text,
  lead_reviewed_at  timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (requester_id <> target_profile_id)
);
```

#### Songs, Media Links & Run-of-Show (`0003_songs_and_run_of_show.sql`)

```sql
CREATE TABLE songs (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title             text NOT NULL,
  artist            text,
  default_key       text NOT NULL DEFAULT 'C',
  bpm               integer CHECK (bpm IS NULL OR (bpm >= 30 AND bpm <= 260)),
  time_signature    text NOT NULL DEFAULT '4/4',
  ccli_number       text,
  tags              text[] NOT NULL DEFAULT '{}',
  chordpro_content  text NOT NULL DEFAULT '',
  pdf_storage_path  text,
  notes             text,
  created_by        uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE song_media_links (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  song_id         uuid NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  provider        media_provider NOT NULL,
  category        media_category NOT NULL DEFAULT 'rehearsal_audio',
  label           text NOT NULL,
  url             text NOT NULL CHECK (url ~* '^https?://'),
  notes           text,
  sort_order      integer NOT NULL DEFAULT 0,
  created_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE run_of_show_items (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id        uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  sort_order        integer NOT NULL,
  item_type         run_item_type NOT NULL DEFAULT 'segment',
  title             text NOT NULL,
  duration_seconds  integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  song_id           uuid REFERENCES songs(id) ON DELETE SET NULL,
  song_key_override text,
  assignee_label    text,
  cue_music         text,
  cue_tech          text,
  cue_presentor     text,
  cue_usher         text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (service_id, sort_order)
);
```

#### Notifications & Web Push (`0004_notifications_and_indexes.sql`)

```sql
CREATE TABLE notifications (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type            notification_type NOT NULL,
  title           text NOT NULL,
  body            text NOT NULL,
  link_url        text,
  metadata        jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE push_subscriptions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id      uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint        text NOT NULL UNIQUE,
  p256dh          text NOT NULL,
  auth            text NOT NULL,
  user_agent      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_used_at    timestamptz
);
```

### 2.3 Indexes & Performance Rationale

```sql
-- Identity & Onboarding
CREATE INDEX idx_profiles_status_role
  ON profiles (status, role);

CREATE INDEX idx_invites_token_unused
  ON invites (token)
  WHERE used_at IS NULL;

-- Teams & Positions
CREATE INDEX idx_positions_team_active
  ON positions (team_id, sort_order)
  WHERE is_active = true;

CREATE INDEX idx_member_positions_position
  ON member_positions (position_id, profile_id);

-- Services & Rostering
CREATE INDEX idx_services_date_status
  ON services (service_date ASC, start_time ASC, status);

CREATE INDEX idx_assignments_service_pos
  ON service_assignments (service_id, position_id);

CREATE INDEX idx_assignments_profile_status
  ON service_assignments (profile_id, status);

-- Fast double-booking conflict lookup (excludes declined slots)
CREATE INDEX idx_assignments_service_profile_active
  ON service_assignments (service_id, profile_id)
  WHERE status <> 'declined';

-- Blockout overlap check (start_date <= service_date AND end_date >= service_date)
CREATE INDEX idx_blockouts_profile_dates
  ON blockout_dates (profile_id, start_date, end_date);

-- Swaps inbox & single-active-swap invariant
CREATE INDEX idx_swaps_target_pending
  ON swap_requests (target_profile_id, created_at DESC)
  WHERE status = 'pending_peer';

CREATE INDEX idx_swaps_pending_lead
  ON swap_requests (status, created_at ASC)
  WHERE status = 'pending_lead';

CREATE UNIQUE INDEX idx_swaps_active_assignment
  ON swap_requests (assignment_id)
  WHERE status IN ('pending_peer', 'pending_lead');

-- Run-of-Show ordering
CREATE INDEX idx_ros_service_order
  ON run_of_show_items (service_id, sort_order);

-- Song Library tag filter & full-text search
CREATE INDEX idx_songs_tags_gin
  ON songs USING gin (tags);

CREATE INDEX idx_songs_fts_gin
  ON songs USING gin (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(artist, '') || ' ' || coalesce(chordpro_content, ''))
  );

CREATE INDEX idx_song_media_song_order
  ON song_media_links (song_id, sort_order);

-- Unread notification badge & feed
CREATE INDEX idx_notifications_unread
  ON notifications (profile_id, created_at DESC)
  WHERE read_at IS NULL;
```

### 2.4 Supabase Storage Buckets

| Bucket | Visibility | Size Limit | MIME Types | Access Pattern |
| :--- | :--- | :--- | :--- | :--- |
| `chord-pdfs` | Private | `10 MB` | `application/pdf` | Upload/download via short-lived signed URLs issued by `/api/v1/songs/:id/pdf-*-url` |
| `avatars` | Public read | `2 MB` | `image/png`, `image/jpeg`, `image/webp` | Authenticated users upload only under `avatars/{user_id}/*` |

### 2.5 Preloaded Seed Data (`seed.sql`)

- **3 Teams:** `Music Team` (`music`), `Production Team` (`production`), `Ushering Team` (`ushering`).
- **17 Default Positions (customizable by Admin):**
  - *Music → Musician:* `Keys`, `Drums`, `Acoustic Guitar`, `Electric Guitar`, `Bass`
  - *Music → Singer:* `Worship Leader`, `Backup Vocalist`
  - *Music → Dancer:* `Choreo Lead`, `Dancer`
  - *Production → Tech:* `FOH Sound`, `Lights`, `Camera & Livestream`
  - *Production → Presentors:* `Slides & Lyrics Operator`
  - *Ushering → Ushering:* `Head Usher`, `Entrance & Greeter`, `Sanctuary & Seating`, `Offering & Communion`
- **3 Service Templates:** `Standard Sunday Service`, `Communion Sunday`, `Youth / Worship Night`.
- **Demo Seed Dataset:** Realistic upcoming Sunday 1st/2nd Services, Midweek Prayer, sample ChordPro songs with rehearsal YouTube/Spotify/Drive links, pending swap, and blockout conflict example for immediate local testing.

---

## 3. REST / Typed API Contract & Error Format

All API routes live under **`/api/v1`**, communicate in UTF-8 JSON, validate inputs with **`@paw/shared` Zod schemas**, and attach an **`x-request-id`** header on every response. When `NEXT_PUBLIC_DEMO_MODE=true`, the optional **`x-paw-demo-persona`** header (or cookie) switches the active demo user persona (`admin`, `music_lead`, `production_lead`, `ushering_lead`, `member`, `pending`) against the same contract.

### 3.1 Standard Envelopes

```ts
export interface ApiMeta {
  requestId: string;
  page?: number;
  pageSize?: number;
  total?: number;
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
  meta?: ApiMeta;
}

export interface ApiErrorDetail {
  field?: string;
  code?: string;
  message: string;
  context?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[];
    requestId: string;
  };
}
```

**Success Example (`200 OK`):**
```json
{
  "ok": true,
  "data": { "id": "svc_01", "title": "Sunday 1st Service", "status": "published" },
  "meta": { "requestId": "req_9f4e2a" }
}
```

**Conflict Error Example (`409 Conflict`):**
```json
{
  "ok": false,
  "error": {
    "code": "CONFLICT_BLOCKOUT_DATE",
    "message": "Member has a blockout date covering 2027-01-03.",
    "details": [
      {
        "field": "profileId",
        "code": "BLOCKOUT_OVERLAP",
        "message": "Family out of town (2027-01-02 to 2027-01-04)",
        "context": { "blockoutId": "blk_04", "canOverride": true }
      }
    ],
    "requestId": "req_7c1d8b"
  }
}
```

### 3.2 Error Code Catalog

| HTTP | `error.code` | Meaning / Trigger | Client Handling |
| :--- | :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Malformed JSON or Zod schema failure | Highlight invalid `details[].field` entries |
| `401` | `UNAUTHENTICATED` | Missing or expired Supabase session | Redirect to `/login` |
| `403` | `ACCOUNT_PENDING_APPROVAL` | Signed-in user has `status = pending_approval` | Route to `/pending` holding screen |
| `403` | `ACCOUNT_SUSPENDED` | User has `status = suspended` | Show suspended message & sign-out button |
| `403` | `FORBIDDEN_ROLE` | Role lacks required global permission | Hide/disable action; show access toast |
| `403` | `FORBIDDEN_TEAM_SCOPE` | Team Lead acting outside assigned `team_id` | Show scoped permission error toast |
| `404` | `NOT_FOUND` | Resource ID does not exist | Render empty/404 state |
| `409` | `CONFLICT_DOUBLE_BOOKED` | Member already assigned in same service | Show warning dialog; allow retry with `allowConflictOverride: true` |
| `409` | `CONFLICT_BLOCKOUT_DATE` | Member marked unavailable on `service_date` | Show blockout reason; allow retry with `allowConflictOverride: true` |
| `409` | `CONFLICT_DUPLICATE` | Unique constraint violation (position, invite, assignment) | Surface duplicate message inline |
| `409` | `CONFLICT_ACTIVE_SWAP` | Assignment already has an open swap request | Link to existing swap request |
| `409` | `INVALID_STATE_TRANSITION` | Illegal swap/approval status transition | Refresh resource state & notify user |
| `422` | `INVALID_CHORDPRO` | Unparseable ChordPro directive/bracket structure | Highlight line/issue in editor |
| `422` | `INVALID_MEDIA_URL` | Non-HTTPS or unsupported media link format | Prompt valid YouTube/Spotify/Drive URL |
| `429` | `RATE_LIMITED` | Too many requests (e.g., invites, notify burst) | Back off and retry |
| `500` | `INTERNAL_ERROR` | Unhandled server error (details redacted) | Display generic message with `requestId` |

### 3.3 Endpoint Catalog

#### Auth & Current User
| Method | Path | Access | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/me` | Authenticated (incl. pending) | — | `{ profile, ledTeamIds, positions }` |
| `PATCH` | `/api/v1/me/preferences` | Active member | `{ preferredTheme?, emailAlerts?, pushAlerts?, phone? }` | Updated `profile` |
| `POST` | `/api/v1/auth/accept-invite` | Authenticated | `{ token }` | `{ profile, status }` (activates or upgrades role per invite) |

#### Teams, Positions, Members & Invites
| Method | Path | Access | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/teams` | Active | — | Array of teams with nested active `positions` & `leads` |
| `POST` | `/api/v1/positions` | Admin | `{ teamId, category, name, sortOrder? }` | Created `position` |
| `PATCH` | `/api/v1/positions/:id` | Admin | `{ category?, name?, sortOrder?, isActive? }` | Updated `position` |
| `DELETE` | `/api/v1/positions/:id` | Admin | — *(soft-archives if referenced)* | `{ id, isActive: false }` |
| `GET` | `/api/v1/members` | Active *(status filter for Admin)* | `?status=&teamId=&positionId=&q=` | Paginated member directory with roles & positions |
| `POST` | `/api/v1/members/:id/approve` | Admin | `{ positionIds?: string[] }` | Updated `profile` (`status: 'active'`) |
| `POST` | `/api/v1/members/:id/reject` | Admin | `{ reason? }` | Updated `profile` (`status: 'suspended'`) |
| `PATCH` | `/api/v1/members/:id/roles` | Admin | `{ role, ledTeamIds?: string[] }` | Updated `profile` + `ledTeamIds` |
| `PATCH` | `/api/v1/members/:id/positions` | Admin or Team Lead *(own team positions)* | `{ positionIds: string[], primaryPositionId? }` | Updated `member_positions` |
| `GET` | `/api/v1/invites` | Admin | — | Active & used invite list |
| `POST` | `/api/v1/invites` | Admin | `{ email?, assignedRole, expiresInDays, notes? }` | Created invite + shareable `/invite/:token` URL |
| `DELETE` | `/api/v1/invites/:id` | Admin | — | `{ deleted: true }` |

#### Services, Rostering & Conflict Warnings
| Method | Path | Access | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/services` | Active | `?from=&to=&status=` | Ordered service summaries with assignment counts |
| `POST` | `/api/v1/services` | Admin or Team Lead | `{ title, serviceType, serviceDate, startTime, endTime?, location?, rehearsalAt?, rehearsalNotes?, themeNotes?, templateId? }` | Created `service` |
| `GET` | `/api/v1/services/:id` | Active | — | Full service detail + assignments + run-of-show + conflict summary |
| `PATCH` | `/api/v1/services/:id` | Admin or Team Lead *(publish/cancel: Admin or Lead)* | Partial service DTO + `{ status? }` | Updated `service` |
| `DELETE` | `/api/v1/services/:id` | Admin | — | `{ deleted: true }` |
| `GET` | `/api/v1/services/:id/conflicts` | Admin or Team Lead | `?profileId=&positionId=` | `{ doubleBookings, blockouts, warnings }` |
| `POST` | `/api/v1/services/:id/assignments` | Admin or Team Lead *(own team)* | `{ positionId, profileId, notes?, allowConflictOverride? }` | Created `service_assignment` *(or `409 CONFLICT_*`)* |
| `DELETE` | `/api/v1/assignments/:id` | Admin or Team Lead *(own team)* | — | `{ deleted: true }` |
| `POST` | `/api/v1/assignments/:id/respond` | Assigned Member | `{ status: 'confirmed' \| 'declined', declineReason? }` | Updated `service_assignment` |
| `GET` | `/api/v1/services/:id/share-text` | Active | `?format=messenger\|viber\|whatsapp&includeRehearsal=true` | `{ text, serviceTitle }` (formatted lineup copy) |

#### Blockouts & Swaps
| Method | Path | Access | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/blockouts` | Active *(own; Leads/Admin view all)* | `?profileId=&from=&to=` | Array of `blockout_dates` |
| `POST` | `/api/v1/blockouts` | Active *(own)* | `{ startDate, endDate, reason? }` | Created `blockout_date` |
| `DELETE` | `/api/v1/blockouts/:id` | Owner or Admin | — | `{ deleted: true }` |
| `GET` | `/api/v1/swaps` | Active *(filtered by ownership/team)* | `?scope=mine\|incoming\|lead_queue&status=` | Enriched `swap_requests` |
| `POST` | `/api/v1/swaps` | Assigned Member | `{ assignmentId, targetProfileId, reason? }` | Created `swap_request` (`pending_peer`) |
| `POST` | `/api/v1/swaps/:id/peer-respond` | Target Member | `{ action: 'accept' \| 'decline', peerNote? }` | Updated swap (`pending_lead` or `rejected`) |
| `POST` | `/api/v1/swaps/:id/lead-review` | Admin or Team Lead *(assignment's team)* | `{ action: 'approve' \| 'reject', leadNote? }` | Updated swap; if approved, atomically reassigns `service_assignments.profile_id` |
| `POST` | `/api/v1/swaps/:id/cancel` | Requester or Admin | — | Updated swap (`cancelled`) |

#### Run-of-Show & Service Templates
| Method | Path | Access | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/services/:id/run-of-show` | Active | — | Ordered items with computed `startTimestamp` |
| `POST` | `/api/v1/services/:id/run-of-show` | Admin or Team Lead | `{ itemType, title, durationSeconds, songId?, songKeyOverride?, assigneeLabel?, cueMusic?, cueTech?, cuePresentor?, cueUsher?, insertAt? }` | Created item |
| `PATCH` | `/api/v1/run-of-show/:itemId` | Admin or Team Lead *(column-scoped)* | Partial item fields *(leads may edit only their team's cue column unless Admin)* | Updated item |
| `DELETE` | `/api/v1/run-of-show/:itemId` | Admin or Team Lead | — | `{ deleted: true }` |
| `PUT` | `/api/v1/services/:id/run-of-show/reorder` | Admin or Team Lead | `{ orderedItemIds: string[] }` | Reordered list with recomputed timestamps |
| `POST` | `/api/v1/services/:id/apply-template` | Admin or Team Lead | `{ templateId, mode: 'replace' \| 'append' }` | Applied run-of-show items |
| `GET` | `/api/v1/templates` | Active | — | Array of `service_templates` |
| `POST` | `/api/v1/templates` | Admin or Team Lead | `{ name, description?, defaultStart?, items[] }` | Created template |
| `GET` | `/api/v1/templates/:id` | Active | — | Template with ordered `items` |
| `PATCH` | `/api/v1/templates/:id` | Admin or Team Lead | Partial template + `items[]` | Updated template |
| `DELETE` | `/api/v1/templates/:id` | Admin | — | `{ deleted: true }` |

#### Songs, ChordPro, Media & PDFs
| Method | Path | Access | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/songs` | Active | `?q=&tag=&key=&page=&pageSize=` | Paginated song catalog |
| `POST` | `/api/v1/songs` | Admin or Music Lead | `{ title, artist?, defaultKey, bpm?, timeSignature?, ccliNumber?, tags?, chordproContent, notes? }` | Created `song` |
| `GET` | `/api/v1/songs/:id` | Active | — | Full song + `mediaLinks` + `hasPdf` |
| `PATCH` | `/api/v1/songs/:id` | Admin or Music Lead | Partial song DTO | Updated `song` |
| `DELETE` | `/api/v1/songs/:id` | Admin or Music Lead | — | `{ deleted: true }` |
| `GET` | `/api/v1/songs/:id/lyrics` | Active | `?key=&includeSectionHeaders=true` | `{ title, key, plainLyrics }` (Presentor 1-click copy) |
| `POST` | `/api/v1/songs/:id/media` | Admin or Music Lead | `{ provider, category, label, url, notes? }` | Created `song_media_link` |
| `DELETE` | `/api/v1/songs/:id/media/:mediaId` | Admin or Music Lead | — | `{ deleted: true }` |
| `POST` | `/api/v1/songs/:id/pdf-upload-url` | Admin or Music Lead | `{ filename, sizeBytes }` | `{ uploadUrl, storagePath, expiresIn }` |
| `GET` | `/api/v1/songs/:id/pdf-download-url` | Active | — | `{ downloadUrl, expiresIn }` |

#### Notifications, Web Push & Offline Sync
| Method | Path | Access | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/notifications` | Active *(own)* | `?unreadOnly=false&page=` | `{ items, unreadCount }` |
| `POST` | `/api/v1/notifications/mark-read` | Active *(own)* | `{ ids?: string[], all?: boolean }` | `{ updatedCount, unreadCount }` |
| `POST` | `/api/v1/push/subscribe` | Active *(own)* | `{ endpoint, keys: { p256dh, auth }, userAgent? }` | `{ subscribed: true }` |
| `DELETE` | `/api/v1/push/subscribe` | Active *(own)* | `{ endpoint }` | `{ unsubscribed: true }` |
| `POST` | `/api/v1/services/:id/notify` | Admin or Team Lead *(own team scope)* | `{ teamIds?: string[], channels: ('in_app'\|'push'\|'email')[], message? }` | `{ recipientsCount, queuedChannels }` |
| `GET` | `/api/v1/offline/upcoming` | Active | `?days=14` | Full bundle: `{ syncedAt, services[], assignments[], runOfShow[], songs[] }` for IndexedDB |

---

## 4. Role Permission Matrix

**Legend:** `Allow` = unrestricted · `Own Only` = user's own records · `Own Team` = scoped to `team_leads.team_id` · `Read Only` = view/copy only · `Deny` = blocked at UI, API (`403`), and RLS.

| Resource / Action | Pending User | Member | Music Lead | Production Lead | Ushering Lead | Ministry Admin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Auth / Own Profile & Theme** | Read Only (`me`) | Own Only | Own Only | Own Only | Own Only | Own Only |
| **Blockout Dates (create/delete)** | Deny | Own Only | Own Only | Own Only | Own Only | Allow (all view; own/admin delete) |
| **Blockout Dates (view team)** | Deny | Own Only | Allow | Allow | Allow | Allow |
| **Generate / Revoke Invite Links** | Deny | Deny | Deny | Deny | Deny | Allow |
| **Approve / Suspend Members** | Deny | Deny | Deny | Deny | Deny | Allow |
| **Assign Global Roles & Team Leads** | Deny | Deny | Deny | Deny | Deny | Allow |
| **Positions CRUD (custom sub-roles)** | Deny | Deny | Read Only | Read Only | Read Only | Allow |
| **Tag Member Positions** | Deny | Own View | Own Team | Own Team | Own Team | Allow |
| **Services (view published lineup)** | Deny | Allow | Allow | Allow | Allow | Allow |
| **Services (create / edit / draft)** | Deny | Deny | Allow | Allow | Allow | Allow |
| **Services (publish / delete)** | Deny | Deny | Publish: Own Team | Publish: Own Team | Publish: Own Team | Allow (incl. delete) |
| **Roster Assignments (assign / remove)** | Deny | Deny | Own Team | Own Team | Own Team | Allow |
| **Roster Assignments (confirm / decline)** | Deny | Own Only | Own Only | Own Only | Own Only | Own Only |
| **Swap Request — Create** | Deny | Own Only | Own Only | Own Only | Own Only | Own Only |
| **Swap Request — Peer Accept / Decline** | Deny | Target Only | Target Only | Target Only | Target Only | Target Only |
| **Swap Request — Lead Approve / Reject** | Deny | Deny | Own Team | Own Team | Own Team | Allow |
| **Service Templates CRUD** | Deny | Read Only | Create/Edit | Create/Edit | Create/Edit | Allow (incl. delete) |
| **Run-of-Show Structure (add/reorder/del)** | Deny | Read Only | Allow | Allow | Allow | Allow |
| **Run-of-Show Cue: `cue_music`** | Deny | Read Only | Allow | Read Only | Read Only | Allow |
| **Run-of-Show Cue: `cue_tech` & `cue_presentor`** | Deny | Read Only | Read Only | Allow | Read Only | Allow |
| **Run-of-Show Cue: `cue_usher`** | Deny | Read Only | Read Only | Read Only | Allow | Allow |
| **Song Library CRUD, Media & PDF Upload** | Deny | Read Only | Allow | Read Only | Read Only | Allow |
| **View Songs, Transpose & Copy Lyrics** | Deny | Allow | Allow | Allow | Allow | Allow |
| **Copy Group Chat Lineup (`share-text`)** | Deny | Allow | Allow | Allow | Allow | Allow |
| **Send Service Notifications (Push/Email)** | Deny | Deny | Own Team | Own Team | Own Team | Allow |
| **Offline Sync Bundle (`/offline/upcoming`)** | Deny | Allow | Allow | Allow | Allow | Allow |

### 3-Layer Defense-in-Depth Enforcement

1. **UI Layer (`@paw/shared/rbac.ts`):** Pure `can(actor, action, resource)` function hides or disables unauthorized controls cleanly.
2. **API Layer (`apps/web/src/lib/auth/`):** Every route handler runs `requireAuth()` → `requireActiveStatus()` → `assertCan(...)`, throwing typed `401` / `403` `ApiErrorResponse` objects (`FORBIDDEN_ROLE`, `FORBIDDEN_TEAM_SCOPE`, `ACCOUNT_PENDING_APPROVAL`).
3. **Database Layer (`0005_rls_policies.sql`):** Supabase PostgreSQL Row-Level Security enforces identical rules using three `SECURITY DEFINER` helpers:
   - `public.is_active_member() → boolean`
   - `public.current_user_role() → ministry_role`
   - `public.is_team_lead_of(target_team_id uuid) → boolean`

**Special Rules:**
- **Multi-Team Leads:** A user with multiple rows in `team_leads` automatically receives the **union** of their team permissions.
- **Swap Approval Scope:** Swap approval checks the `team_id` of the assignment's `position_id` (not the requester's primary team), ensuring cross-team volunteers always route approvals to the correct Team Lead.

---

## 5. Ordered Vertical Slice Build Plan

Each slice delivers **end-to-end working UI + API + validation + Demo Mode parity + Supabase schema** and must pass its exit gate before starting the next slice.

```mermaid
flowchart LR
  S0["Slice 0\nBootstrap, Theme,\nAuth & Demo Shell"] --> S1["Slice 1\nTeams, Positions,\nMembers & Invites"]
  S1 --> S2["Slice 2\nScheduling, Blockouts\n& Conflict Warnings"]
  S2 --> S3["Slice 3\nSwaps & Group Chat\nLineup Formatter"]
  S2 --> S4["Slice 4\nMusic Hub, ChordPro\n& Media/PDF"]
  S4 --> S5["Slice 5\nRun-of-Show, Cues,\nTemplates & Print"]
  S3 --> S6["Slice 6\nPush/Email Alerts &\nOffline PWA Sync"]
  S5 --> S6
```

### Slice 0 — Monorepo Bootstrap, Brand System, PWA Shell & Auth/Demo Gate
- **Depends on:** None (Plan Approval).
- **Deliverables:**
  - Root `package.json` (npm workspaces), `tsconfig.base.json`, `.env.example`, `.gitignore`.
  - `@paw/shared` base (`enums.ts`, `api-envelope.ts`, `rbac.ts` + Vitest tests).
  - `@paw/db` SQL migrations `0001`–`0005`, `seed.sql` (TACC teams, 17 default positions, demo data).
  - `@paw/web` Next.js App Router + Tailwind CSS configured with TACC Flame Torch dark/light tokens, `Montserrat`/`Inter` fonts, generated PWA icons from `tacc Main LOGO.png`, `manifest.webmanifest`, stub `sw.js`.
  - Responsive app shell (PC sidebar + mobile bottom bar), Light/Dark toggle, Login/Signup/Pending pages, `/api/v1/me`, and **Local Demo Role Switcher**.
- **Exit Gate:** `npm.cmd run typecheck`, `npm.cmd test -w @paw/shared`, `npm.cmd run build -w @paw/web`; visual inspection on desktop (`1440×900`) and mobile (`390×844`) in dark & light themes.

### Slice 1 — Teams, Customizable Positions, Member Directory & Onboarding
- **Depends on:** Slice 0.
- **Deliverables:**
  - `/api/v1/teams`, `/api/v1/positions*`, `/api/v1/members*`, `/api/v1/invites*`, `/api/v1/auth/accept-invite`.
  - `/team` page: Team & Position Manager (customizable sub-roles under Music/Production/Ushering), Multi-role Member Directory, Invite Link Generator, Pending Approval Queue.
  - `/invite/[token]` onboarding page.
- **Exit Gate:** Admin can add/archive a position, tag a member with multi-team roles, generate an invite, approve/suspend a pending signup; Team Lead cannot mutate another team's positions (`403 FORBIDDEN_TEAM_SCOPE`).

### Slice 2 — Multi-Service Scheduling, Blockout Dates & Conflict Warnings
- **Depends on:** Slice 1.
- **Deliverables:**
  - `/api/v1/services*`, `/api/v1/assignments*`, `/api/v1/blockouts*`.
  - `/services` multi-service calendar & list (Sunday 1st/2nd, Midweek, Special Events + rehearsal times).
  - `/services/[id]` interactive Roster Matrix grouped by Music / Production / Ushering with live conflict badges (`CONFLICT_DOUBLE_BOOKED`, `CONFLICT_BLOCKOUT_DATE`) and explicit override modal.
  - `/availability` blockout date CRUD + Dashboard "My Upcoming Services" confirm/decline with reason.
- **Exit Gate:** Creating overlapping blockouts or double-booking triggers structured `409` warnings; overriding sets `conflict_override = true`; members confirm/decline and statuses update live.

### Slice 3 — Peer-to-Peer Swaps & 1-Click Group Chat Formatter
- **Depends on:** Slice 2.
- **Deliverables:**
  - `/api/v1/swaps*` (2-stage state machine: `pending_peer` → `pending_lead` → atomic reassignment on `approved`).
  - `/api/v1/services/:id/share-text` + `@paw/shared/chat-formatter.ts` (Messenger, Viber, WhatsApp clean lineup & rehearsal reminder templates).
  - Swap request modal on assignments, Inbox/Lead Queue tabs in `/availability`, and 1-click "Copy Lineup" button on Dashboard & Service Detail.
- **Exit Gate:** Unit tests verify chat formatter output and swap state guards (`CONFLICT_ACTIVE_SWAP`, `INVALID_STATE_TRANSITION`); full swap cycle passes in Demo Mode across Member → Peer → Team Lead.

### Slice 4 — Music & Rehearsal Hub (`@paw/chord-engine` + Media + PDF)
- **Depends on:** Slice 2 *(parallelizable with Slice 3)*.
- **Deliverables:**
  - Full `@paw/chord-engine`: ChordPro parser, chromatic transposer (sharp/flat + slash chords), Capo helper, Nashville Number System converter, clean Presentor "Lyrics Only" extractor + comprehensive Vitest suite.
  - `/api/v1/songs*` (including `/lyrics`, `/media`, `/pdf-upload-url`, `/pdf-download-url`).
  - `/songs` library (search, BPM/key/tag filters) + `/songs/[id]` live chord chart viewer with key buttons, Capo/Nashville toggle, 1-click "Copy Lyrics Only", YouTube/Spotify/Google Drive embeds (rehearsal audio & dance choreography videos), and PDF chart attachment.
- **Exit Gate:** `npm.cmd test -w @paw/chord-engine` passes (covering enharmonics, slash chords, capo, Nashville, lyrics stripping); Presentor lyrics copy strips all `[chords]` & directives cleanly.

### Slice 5 — Run-of-Show Planner, Templates & Print/PDF Export
- **Depends on:** Slice 4.
- **Deliverables:**
  - `/api/v1/services/:id/run-of-show*`, `/api/v1/run-of-show/:itemId`, `/api/v1/templates*`, `/api/v1/services/:id/apply-template`.
  - `/templates` reusable Service Templates builder (with preloaded Standard Sunday, Communion Sunday, Youth Night).
  - Service Detail Run-of-Show tab: reorderable timeline, auto-calculated timestamps from `start_time`, song linking with `song_key_override` (click-through opens transposed chart in that service key!), and per-team cue columns (`Music`, `Tech`, `Presentor`, `Usher`) obeying team-lead column scoping.
  - `/services/[id]/print` print-ready & PDF-exportable sheet with TACC Flame Torch header and `@media print` styling.
- **Exit Gate:** Applying a template populates ordered rows; reordering recalculates timestamps; changing Music/Tech/Presentor/Usher cues enforces RBAC; print preview fits cleanly on A4/Letter pages.

### Slice 6 — Notifications (In-App, Web Push, Email) & Offline PWA Hardening
- **Depends on:** Slice 3 & Slice 5.
- **Deliverables:**
  - `/api/v1/notifications*`, `/api/v1/push/subscribe`, `/api/v1/services/:id/notify`, `/api/v1/offline/upcoming`.
  - `web-push` (VAPID) sender & `resend` HTML email templates (gracefully no-op/log in Demo Mode without keys).
  - `/notifications` feed, header unread badge, push opt-in banner.
  - Full Service Worker (`sw.js`) + IndexedDB snapshot sync caching upcoming 14 days of services, lineups, run-of-show, and chord charts with an offline status indicator banner.
- **Exit Gate:** Full `typecheck`, `test`, `build` pass; manual offline DevTools test proves upcoming Sunday lineup, chords, lyrics, and run-of-show render cleanly while disconnected; push notification payload handler verified.

---

### Quality Gate Matrix

| Gate | Command / Method | Required For |
| :--- | :--- | :--- |
| Type Safety | `npm.cmd run typecheck` | Every slice |
| Unit Tests | `npm.cmd test` (`@paw/shared`, `@paw/chord-engine`) | Slices 0, 3, 4, 6 |
| Production Build | `npm.cmd run build -w @paw/web` | Every slice |
| Responsive UI | Desktop `1440×900` + Mobile `390×844`, Dark & Light | Slices 0–6 |
| RBAC Check | Demo Role Switcher across all 6 personas (`403` verification) | Slices 1–5 |
| Offline Stage Test | DevTools Offline reload after syncing `/api/v1/offline/upcoming` | Slice 6 |
