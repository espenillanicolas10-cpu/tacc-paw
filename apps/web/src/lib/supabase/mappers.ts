import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@paw/db';
import {
  meDataSchema,
  type MeData,
  type MemberPositionSummary,
  type Profile,
  type TeamSlug,
} from '@paw/shared';

type ProfileRow = Database['public']['Tables']['profiles']['Row'];

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/**
 * Normalizes PostgreSQL timestamptz strings (e.g. "+00:00" offsets) into strict
 * UTC ISO-8601 strings ending in "Z" so @paw/shared Zod `z.string().datetime()`
 * validation always succeeds.
 */
export function toIsoTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid timestamp value: "${value}".`);
  }
  return date.toISOString();
}

export function mapProfileRowToProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone,
    avatarUrl: row.avatar_url,
    role: row.role,
    status: row.status,
    preferredTheme: row.preferred_theme === 'light' ? 'light' : 'dark',
    emailAlerts: row.email_alerts,
    pushAlerts: row.push_alerts,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at ? toIsoTimestamp(row.approved_at) : null,
    suspensionReason: row.suspension_reason,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

export async function loadSupabaseMe(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<MeData | null> {
  const [profileRes, leadsRes, positionsRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase
      .from('team_leads')
      .select('team_id, teams(id, slug)')
      .eq('profile_id', userId),
    supabase
      .from('member_positions')
      .select(
        'is_primary, positions(id, category, name, team_id, teams(id, slug, name))',
      )
      .eq('profile_id', userId),
  ]);

  if (profileRes.error) {
    throw new Error(`Failed to load profile: ${profileRes.error.message}`);
  }
  if (!profileRes.data) {
    return null;
  }
  if (leadsRes.error) {
    throw new Error(`Failed to load team lead roles: ${leadsRes.error.message}`);
  }
  if (positionsRes.error) {
    throw new Error(
      `Failed to load member positions: ${positionsRes.error.message}`,
    );
  }

  const ledTeamIds: string[] = [];
  const ledTeamSlugs: TeamSlug[] = [];
  for (const row of leadsRes.data ?? []) {
    const team = unwrapSingle(
      row.teams as { id: string; slug: TeamSlug } | Array<{ id: string; slug: TeamSlug }> | null,
    );
    if (!team) continue;
    ledTeamIds.push(team.id);
    if (!ledTeamSlugs.includes(team.slug)) {
      ledTeamSlugs.push(team.slug);
    }
  }

  const positions: MemberPositionSummary[] = [];
  for (const row of positionsRes.data ?? []) {
    const position = unwrapSingle(
      row.positions as
        | {
            id: string;
            category: string;
            name: string;
            team_id: string;
            teams:
              | { id: string; slug: TeamSlug; name: string }
              | Array<{ id: string; slug: TeamSlug; name: string }>
              | null;
          }
        | Array<{
            id: string;
            category: string;
            name: string;
            team_id: string;
            teams:
              | { id: string; slug: TeamSlug; name: string }
              | Array<{ id: string; slug: TeamSlug; name: string }>
              | null;
          }>
        | null,
    );
    if (!position) continue;
    const team = unwrapSingle(position.teams);
    if (!team) continue;
    positions.push({
      positionId: position.id,
      teamId: team.id,
      teamSlug: team.slug,
      teamName: team.name,
      category: position.category,
      positionName: position.name,
      isPrimary: row.is_primary,
    });
  }

  return meDataSchema.parse({
    profile: mapProfileRowToProfile(profileRes.data),
    ledTeamIds,
    ledTeamSlugs,
    positions,
    mode: 'supabase',
  });
}
