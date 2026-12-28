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
  it('contains sequential NNNN_snake_case.sql migrations 0000..0006', () => {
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
    ]);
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
