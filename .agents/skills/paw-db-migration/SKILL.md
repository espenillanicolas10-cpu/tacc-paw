---
name: paw-db-migration
description: >-
  Adds sequential PostgreSQL migrations, RLS policies, guard triggers, indexes,
  storage policies, seed updates, and database type sync under packages/db. Use
  whenever changing database schema, constraints, security policies, or seed
  data in PAW.
---

# PAW Database Migration Workflow

Follow `GEMINI.md` Rule 2 and `SPEC.md` Sections 2 & 4 for every PostgreSQL / Supabase change.

## Steps

1. **Create a new sequential migration (never edit committed migrations)**
   - Inspect `packages/db/supabase/migrations/` for the highest existing prefix (currently `0000`–`0006`).
   - Add `packages/db/supabase/migrations/NNNN_<snake_case_description>.sql`.
   - Never modify or delete previously committed/applied migration files.

2. **Enforce 3-layer RBAC & integrity in SQL**
   - Enable RLS (`ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;`) on every new table.
   - Reuse existing `SECURITY DEFINER` helpers (`SET search_path = public`):
     - `public.is_active_member()`
     - `public.current_user_role()`
     - `public.is_team_lead_of(target_team_id uuid)`
     - `public.is_lead_of_team_slug(target_slug team_slug)`
   - Always specify explicit `WITH CHECK` clauses on `INSERT` and `UPDATE` policies — do not rely on PostgreSQL reusing `USING` when column values (like `position_id`, `status`, `role`, or `assignment_id`) can change.
   - Verify `public.is_active_member()` on user-owned `SELECT`/`INSERT`/`UPDATE` policies so `suspended` and `pending_approval` accounts cannot bypass RLS.
   - Add `BEFORE INSERT` / `BEFORE UPDATE` guard triggers whenever RLS alone cannot restrict individual columns or multi-stage state transitions (e.g., `profiles` role/status fields, `swap_requests` transitions, `run_of_show_items` / `service_template_items` cue columns, `notifications.read_at`).
   - Use `DEFERRABLE INITIALLY DEFERRED` on unique ordering constraints that must be atomically reordered (e.g., `(service_id, sort_order)`).
   - Add matching `storage.objects` policies when creating or modifying buckets (e.g., isolating `avatars/{user_id}/*` uploads).
   - Check `lead`-scoped policies verify actual `team_leads` membership, not just `role = 'team_lead'`.

3. **Keep types, seed data, and migration tests in sync**
   - Update `packages/db/src/database.types.ts` to match every new enum, table, column, or RPC.
   - Update `packages/db/supabase/seed.sql` idempotently (`ON CONFLICT DO NOTHING` / `DO UPDATE`) when default teams, positions, or templates change.
   - Update `packages/db/src/__tests__/migrations.test.ts`: append the new migration filename to the ordered list assertion and add assertions covering critical new policies, triggers, constraints, or indexes.

4. **Verify**
   - Run on Windows PowerShell 5.1:
     ```powershell
     npm.cmd test -w @paw/db; if ($LASTEXITCODE -eq 0) { npm.cmd run typecheck }; if ($LASTEXITCODE -eq 0) { npm.cmd run lint }
     ```
   - Ensure Demo Mode repositories (`apps/web/src/lib/demo/*`) enforce identical rules (`GEMINI.md` Rule 6).
