import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const currentDir = dirname(fileURLToPath(import.meta.url));
const migrationsDir = resolve(currentDir, '../../supabase/migrations');
const seedPath = resolve(currentDir, '../../supabase/seed.sql');

const EXPECTED_ENUMS = [
  'ministry_role',
  'account_status',
  'team_slug',
  'service_status',
  'assignment_status',
  'swap_status',
  'run_item_type',
  'media_provider',
  'media_category',
  'notification_type',
];

const EXPECTED_TABLES = [
  'profiles',
  'invites',
  'teams',
  'team_leads',
  'positions',
  'member_positions',
  'service_templates',
  'service_template_items',
  'services',
  'service_assignments',
  'blockout_dates',
  'swap_requests',
  'songs',
  'song_media_links',
  'run_of_show_items',
  'notifications',
  'push_subscriptions',
];

const EXPECTED_INDEXES = [
  'idx_profiles_status_role',
  'idx_invites_token_unused',
  'idx_positions_team_active',
  'idx_member_positions_position',
  'idx_services_date_status',
  'idx_assignments_service_pos',
  'idx_assignments_profile_status',
  'idx_assignments_service_profile_active',
  'idx_blockouts_profile_dates',
  'idx_swaps_target_pending',
  'idx_swaps_pending_lead',
  'idx_swaps_active_assignment',
  'idx_ros_service_order',
  'idx_songs_tags_gin',
  'idx_songs_fts_gin',
  'idx_song_media_song_order',
  'idx_notifications_unread',
];

const EXPECTED_DEFAULT_POSITIONS = [
  'Keys',
  'Drums',
  'Acoustic Guitar',
  'Electric Guitar',
  'Bass',
  'Worship Leader',
  'Backup Vocalist',
  'Choreo Lead',
  'Dancer',
  'FOH Sound',
  'Lights',
  'Camera & Livestream',
  'Slides & Lyrics Operator',
  'Head Usher',
  'Entrance & Greeter',
  'Sanctuary & Seating',
  'Offering & Communion',
];

describe('@paw/db migrations & seed', () => {
  it('contains sequential NNNN_snake_case.sql migrations 0000..0011', () => {
    expect(existsSync(migrationsDir)).toBe(true);

    const files = readdirSync(migrationsDir)
      .filter((name) => name.endsWith('.sql'))
      .sort();

    expect(files).toEqual([
      '0000_init_extensions.sql',
      '0001_enums_and_core.sql',
      '0002_scheduling_and_swaps.sql',
      '0003_songs_and_run_of_show.sql',
      '0004_notifications_and_indexes.sql',
      '0005_rls_policies.sql',
      '0006_harden_rls_and_column_guards.sql',
      '0007_harden_rls_round2.sql',
      '0008_lock_down_security_definer_functions.sql',
      '0009_add_profile_suspension_reason.sql',
      '0010_swap_assignment_sync_triggers.sql',
      '0011_ros_template_rpc_guards.sql',
    ]);
  });

  it('adds cue guard RPC bypass and atomic ROS reorder RPC in 0011', () => {
    const sql = readFileSync(
      resolve(migrationsDir, '0011_ros_template_rpc_guards.sql'),
      'utf8',
    );
    expect(sql).toContain("current_setting('app.bypass_cue_guard', true) = 'on'");
    expect(sql).toContain('public.reorder_run_of_show_items(');
    expect(sql).toContain('WITH ORDINALITY');
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.guard_ros_cue_columns() FROM PUBLIC, anon, authenticated;',
    );
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.reorder_run_of_show_items(uuid, uuid[]) FROM PUBLIC, anon;',
    );
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.reorder_run_of_show_items(uuid, uuid[]) TO authenticated;',
    );
  });

  it('adds atomic swap-to-assignment sync triggers and revokes execute in 0010', () => {
    const sql = readFileSync(
      resolve(migrationsDir, '0010_swap_assignment_sync_triggers.sql'),
      'utf8',
    );
    expect(sql).toContain('previous_assignment_status assignment_status NOT NULL DEFAULT');
    expect(sql).toContain("current_setting('app.bypass_assignment_guard', true) = 'on'");
    expect(sql).toContain('public.sync_swap_insert()');
    expect(sql).toContain('public.sync_swap_status_to_assignment()');
    expect(sql).toContain('trg_sync_swap_insert');
    expect(sql).toContain('trg_sync_swap_status_to_assignment');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.sync_swap_insert() FROM PUBLIC, anon, authenticated;');
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.sync_swap_status_to_assignment() FROM PUBLIC, anon, authenticated;',
    );
  });

  it('adds suspension_reason column and guards it in guard_profiles_update in 0009', () => {
    const sql = readFileSync(
      resolve(migrationsDir, '0009_add_profile_suspension_reason.sql'),
      'utf8',
    );
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS suspension_reason text');
    expect(sql).toContain('char_length(suspension_reason) <= 240');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.guard_profiles_update()');
    expect(sql).toContain('NEW.suspension_reason IS DISTINCT FROM OLD.suspension_reason');
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.guard_profiles_update() FROM PUBLIC, anon, authenticated;',
    );
  });

  it('locks down SECURITY DEFINER execute grants, sets search_path, and adds auth signup trigger in 0008', () => {
    const sql = readFileSync(
      resolve(migrationsDir, '0008_lock_down_security_definer_functions.sql'),
      'utf8',
    );
    expect(sql).toContain('SET search_path = public');
    expect(sql).toContain('public.set_updated_at()');
    expect(sql).toContain('public.handle_new_auth_user()');
    expect(sql).toContain('on_auth_user_created');
    expect(sql).toContain('AFTER INSERT ON auth.users');
    expect(sql).toContain("VALUES (NEW.id, lower(NEW.email), v_full_name, 'member', 'pending_approval')");
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon;');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM authenticated;');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.guard_profiles_update() FROM PUBLIC, anon;');
    expect(sql).toContain('REVOKE ALL ON FUNCTION public.guard_profiles_update() FROM authenticated;');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.is_active_member() TO authenticated;');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.apply_template_to_service(uuid, uuid, text) TO authenticated;');
    expect(sql).toContain('GRANT EXECUTE ON FUNCTION public.duplicate_service_template(uuid, text) TO authenticated;');
  });

  it('closes Batch 1 RLS gaps, adds template RPCs, notifications guard, and storage policies in 0007', () => {
    const sql = readFileSync(
      resolve(migrationsDir, '0007_harden_rls_round2.sql'),
      'utf8',
    );
    expect(sql).toContain('public.is_any_team_lead()');
    expect(sql).toContain("status = 'pending_peer'");
    expect(sql).toContain('sa.profile_id = auth.uid()');
    expect(sql).toContain('v_new_team_id');
    expect(sql).toContain('trg_guard_template_items_cue_columns');
    expect(sql).toContain('public.apply_template_to_service(');
    expect(sql).toContain('public.duplicate_service_template(');
    expect(sql).toContain('trg_guard_notifications_update');
    expect(sql).toContain("bucket_id = 'avatars'");
    expect(sql).toContain("bucket_id = 'chord-pdfs'");
  });

  it('hardens RLS policies, column guards, invite team scope, and deferrable ROS ordering in 0006', () => {
    const sql = readFileSync(
      resolve(migrationsDir, '0006_harden_rls_and_column_guards.sql'),
      'utf8',
    );
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS led_team_ids uuid[]');
    expect(sql).toContain('trg_guard_profiles_update');
    expect(sql).toContain('trg_guard_assignments_update');
    expect(sql).toContain('trg_guard_swaps_update');
    expect(sql).toContain('trg_guard_ros_cue_columns');
    expect(sql).toContain("status IN ('published', 'completed')");
    expect(sql).toContain('DEFERRABLE INITIALLY DEFERRED');
  });

  it('defines all 10 enums, 17 tables, 17 indexes, and RLS enablement', () => {
    const files = readdirSync(migrationsDir)
      .filter((name) => name.endsWith('.sql'))
      .sort();
    const combinedSql = files
      .map((f) => readFileSync(resolve(migrationsDir, f), 'utf8'))
      .join('\n');

    for (const enumName of EXPECTED_ENUMS) {
      expect(combinedSql).toContain(`CREATE TYPE ${enumName} AS ENUM`);
    }

    for (const tableName of EXPECTED_TABLES) {
      expect(combinedSql).toContain(`CREATE TABLE ${tableName} (`);
      expect(combinedSql).toContain(
        `ALTER TABLE ${tableName} ENABLE ROW LEVEL SECURITY;`,
      );
    }

    for (const indexName of EXPECTED_INDEXES) {
      expect(combinedSql).toContain(indexName);
    }
  });

  it('seeds all 3 teams and 17 default positions idempotently', () => {
    const seedSql = readFileSync(seedPath, 'utf8');
    expect(seedSql).toContain("'music'");
    expect(seedSql).toContain("'production'");
    expect(seedSql).toContain("'ushering'");

    for (const positionName of EXPECTED_DEFAULT_POSITIONS) {
      expect(seedSql).toContain(`'${positionName}'`);
    }
  });
});
