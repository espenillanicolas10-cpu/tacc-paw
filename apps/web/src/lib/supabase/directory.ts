import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@paw/db';
import {
  can,
  type CreateInviteRequest,
  type CreatePositionRequest,
  type Invite,
  type InvitePreview,
  type InviteStatus,
  type MemberDirectoryItem,
  type MemberPositionSummary,
  type MembersQuery,
  type MinistryRole,
  type Position,
  type RbacActor,
  type TeamLeadSummary,
  type TeamSlug,
  type TeamWithPositions,
  type UpdateMemberPositionsRequest,
  type UpdatePositionRequest,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import { createAdminSupabaseClient } from './admin';
import { getSupabaseServiceRoleKey } from './config';
import { mapProfileRowToProfile, toIsoTimestamp } from './mappers';

type DbClient = SupabaseClient<Database>;
type PositionRow = Database['public']['Tables']['positions']['Row'];
type InviteRow = Database['public']['Tables']['invites']['Row'];

const ROLE_RANK: Record<MinistryRole, number> = {
  member: 1,
  team_lead: 2,
  ministry_admin: 3,
};

function unwrapSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapPositionRow(row: PositionRow): Position {
  return {
    id: row.id,
    teamId: row.team_id,
    category: row.category,
    name: row.name,
    sortOrder: row.sort_order,
    isActive: row.is_active,
  };
}

function mapDbError(error: { code?: string; message: string }, fallback: string): never {
  if (error.code === '42501') {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_TEAM_SCOPE',
      'You do not have permission to perform this action.',
    );
  }
  if (error.code === '23505') {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      'A matching record already exists.',
    );
  }
  if (error.code === 'PGRST116') {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Requested record was not found.');
  }
  throw new ApiHttpError(500, 'INTERNAL_ERROR', `${fallback}: ${error.message}`);
}

export function maskInviteEmail(email: string | null): string | null {
  if (!email) return null;
  const [local, domain] = email.split('@');
  if (!local || !domain) return null;
  return `${local.slice(0, 2)}***@${domain}`;
}

export function computeInviteStatus(invite: {
  used_at: string | null;
  expires_at: string;
}): InviteStatus {
  if (invite.used_at) return 'used';
  if (new Date(invite.expires_at).getTime() <= Date.now()) return 'expired';
  return 'active';
}

export function promoteRoleByRank(
  currentRole: MinistryRole,
  inviteRole: MinistryRole,
): MinistryRole {
  return ROLE_RANK[inviteRole] > ROLE_RANK[currentRole]
    ? inviteRole
    : currentRole;
}

export function computeMemberPositionDiff(
  current: Array<{ positionId: string; isPrimary: boolean }>,
  finalPositionIds: string[],
  primaryId: string | null,
): {
  toDelete: string[];
  toInsert: Array<{ positionId: string; isPrimary: boolean }>;
  toUpdatePrimary: Array<{ positionId: string; isPrimary: boolean }>;
} {
  const currentMap = new Map(current.map((entry) => [entry.positionId, entry.isPrimary]));
  const finalSet = new Set(finalPositionIds);

  const toDelete: string[] = [];
  for (const entry of current) {
    if (!finalSet.has(entry.positionId)) {
      toDelete.push(entry.positionId);
    }
  }

  const toInsert: Array<{ positionId: string; isPrimary: boolean }> = [];
  const toUpdatePrimary: Array<{ positionId: string; isPrimary: boolean }> = [];

  for (const positionId of finalPositionIds) {
    const nextPrimary = positionId === primaryId;
    const existingPrimary = currentMap.get(positionId);
    if (existingPrimary === undefined) {
      toInsert.push({ positionId, isPrimary: nextPrimary });
    } else if (existingPrimary !== nextPrimary) {
      toUpdatePrimary.push({ positionId, isPrimary: nextPrimary });
    }
  }

  return { toDelete, toInsert, toUpdatePrimary };
}

function buildInviteDto(row: InviteRow, creatorName: string): Invite {
  return {
    id: row.id,
    token: row.token,
    email: row.email,
    assignedRole: row.assigned_role,
    ledTeamIds: [...row.led_team_ids],
    notes: row.notes,
    status: computeInviteStatus(row),
    inviteUrl: `/invite/${row.token}`,
    createdBy: row.created_by,
    createdByName: creatorName,
    expiresAt: toIsoTimestamp(row.expires_at),
    usedBy: row.used_by,
    usedAt: row.used_at ? toIsoTimestamp(row.used_at) : null,
    createdAt: toIsoTimestamp(row.created_at),
  };
}

async function loadMemberDirectoryItem(
  supabase: DbClient,
  profileId: string,
): Promise<MemberDirectoryItem> {
  const [profileRes, leadsRes, positionsRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', profileId).maybeSingle(),
    supabase
      .from('team_leads')
      .select('team_id, teams(id, slug)')
      .eq('profile_id', profileId),
    supabase
      .from('member_positions')
      .select(
        'is_primary, positions(id, category, name, team_id, teams(id, slug, name))',
      )
      .eq('profile_id', profileId),
  ]);

  if (profileRes.error) {
    mapDbError(profileRes.error, 'Failed to load member profile');
  }
  if (!profileRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }
  if (leadsRes.error) {
    mapDbError(leadsRes.error, 'Failed to load member team leads');
  }
  if (positionsRes.error) {
    mapDbError(positionsRes.error, 'Failed to load member positions');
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

  return {
    profile: mapProfileRowToProfile(profileRes.data),
    ledTeamIds,
    ledTeamSlugs,
    positions,
  };
}

export async function listSupabaseTeams(
  supabase: DbClient,
  includeArchived = false,
): Promise<TeamWithPositions[]> {
  let positionsQuery = supabase
    .from('positions')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (!includeArchived) {
    positionsQuery = positionsQuery.eq('is_active', true);
  }

  const [teamsRes, positionsRes, leadsRes] = await Promise.all([
    supabase.from('teams').select('*').order('sort_order', { ascending: true }),
    positionsQuery,
    supabase
      .from('team_leads')
      .select('team_id, profiles!team_leads_profile_id_fkey(id, full_name, email, role, status)'),
  ]);

  if (teamsRes.error) mapDbError(teamsRes.error, 'Failed to load teams');
  if (positionsRes.error) {
    mapDbError(positionsRes.error, 'Failed to load positions');
  }
  if (leadsRes.error) mapDbError(leadsRes.error, 'Failed to load team leads');

  const leadsByTeamId = new Map<string, TeamLeadSummary[]>();
  for (const row of leadsRes.data ?? []) {
    const profile = unwrapSingle(row.profiles);
    if (!profile || profile.status !== 'active' || profile.role !== 'team_lead') {
      continue;
    }
    const summary: TeamLeadSummary = {
      id: profile.id,
      fullName: profile.full_name,
      email: profile.email,
    };
    const bucket = leadsByTeamId.get(row.team_id);
    if (bucket) {
      bucket.push(summary);
    } else {
      leadsByTeamId.set(row.team_id, [summary]);
    }
  }

  const positionsByTeamId = new Map<string, Position[]>();
  for (const posRow of positionsRes.data ?? []) {
    const mapped = mapPositionRow(posRow);
    const bucket = positionsByTeamId.get(mapped.teamId);
    if (bucket) {
      bucket.push(mapped);
    } else {
      positionsByTeamId.set(mapped.teamId, [mapped]);
    }
  }

  return (teamsRes.data ?? []).map((team) => ({
    id: team.id,
    slug: team.slug,
    name: team.name,
    description: team.description,
    sortOrder: team.sort_order,
    leads: leadsByTeamId.get(team.id) ?? [],
    positions: [...(positionsByTeamId.get(team.id) ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
    ),
  }));
}

export async function createSupabasePosition(
  supabase: DbClient,
  input: CreatePositionRequest,
): Promise<Position> {
  const [teamRes, existingRes] = await Promise.all([
    supabase.from('teams').select('id').eq('id', input.teamId).maybeSingle(),
    supabase.from('positions').select('*').eq('team_id', input.teamId),
  ]);

  if (teamRes.error) mapDbError(teamRes.error, 'Failed to verify team');
  if (!teamRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Team not found.');
  }
  if (existingRes.error) {
    mapDbError(existingRes.error, 'Failed to check existing positions');
  }

  const existing = existingRes.data ?? [];
  const duplicate = existing.find(
    (p) =>
      p.category.toLowerCase() === input.category.toLowerCase() &&
      p.name.toLowerCase() === input.name.toLowerCase(),
  );
  if (duplicate) {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      `Position "${input.name}" already exists under ${input.category}.`,
    );
  }

  const nextSort =
    input.sortOrder ??
    existing.reduce((max, p) => (p.sort_order > max ? p.sort_order : max), 0) +
      1;

  const { data, error } = await supabase
    .from('positions')
    .insert({
      team_id: input.teamId,
      category: input.category,
      name: input.name,
      sort_order: nextSort,
      is_active: true,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new ApiHttpError(
        409,
        'CONFLICT_DUPLICATE',
        `Position "${input.name}" already exists under ${input.category}.`,
      );
    }
    mapDbError(error, 'Failed to create position');
  }

  return mapPositionRow(data);
}

export async function updateSupabasePosition(
  supabase: DbClient,
  id: string,
  input: UpdatePositionRequest,
): Promise<Position> {
  const { data: current, error: fetchError } = await supabase
    .from('positions')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (fetchError) mapDbError(fetchError, 'Failed to load position');
  if (!current) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Position not found.');
  }

  const nextCategory = input.category ?? current.category;
  const nextName = input.name ?? current.name;

  const { data: siblings, error: siblingsError } = await supabase
    .from('positions')
    .select('id, category, name')
    .eq('team_id', current.team_id)
    .neq('id', id);

  if (siblingsError) {
    mapDbError(siblingsError, 'Failed to validate position uniqueness');
  }

  const duplicate = (siblings ?? []).find(
    (p) =>
      p.category.toLowerCase() === nextCategory.toLowerCase() &&
      p.name.toLowerCase() === nextName.toLowerCase(),
  );
  if (duplicate) {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      `Position "${nextName}" already exists under ${nextCategory}.`,
    );
  }

  const updatePayload: Database['public']['Tables']['positions']['Update'] = {
    category: nextCategory,
    name: nextName,
  };
  if (input.sortOrder !== undefined) updatePayload.sort_order = input.sortOrder;
  if (input.isActive !== undefined) updatePayload.is_active = input.isActive;

  const { data, error } = await supabase
    .from('positions')
    .update(updatePayload)
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new ApiHttpError(
        409,
        'CONFLICT_DUPLICATE',
        `Position "${nextName}" already exists under ${nextCategory}.`,
      );
    }
    mapDbError(error, 'Failed to update position');
  }

  return mapPositionRow(data);
}

export async function archiveSupabasePosition(
  supabase: DbClient,
  id: string,
): Promise<{ id: string; isActive: false }> {
  const { data, error } = await supabase
    .from('positions')
    .update({ is_active: false })
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) mapDbError(error, 'Failed to archive position');
  if (!data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Position not found.');
  }

  return { id: data.id, isActive: false };
}

export async function listSupabaseMembers(
  supabase: DbClient,
  filters: MembersQuery,
  canSeeNonActive: boolean,
  viewer?: { id: string; canViewPhones: boolean },
): Promise<{ items: MemberDirectoryItem[]; total: number }> {
  const [profilesRes, leadsRes, memberPositionsRes, positionsRes, teamsRes] =
    await Promise.all([
      supabase.from('profiles').select('*'),
      supabase.from('team_leads').select('team_id, profile_id'),
      supabase
        .from('member_positions')
        .select('profile_id, position_id, is_primary'),
      supabase.from('positions').select('*'),
      supabase.from('teams').select('*'),
    ]);

  if (profilesRes.error) {
    mapDbError(profilesRes.error, 'Failed to load members');
  }
  if (leadsRes.error) {
    mapDbError(leadsRes.error, 'Failed to load team leads');
  }
  if (memberPositionsRes.error) {
    mapDbError(memberPositionsRes.error, 'Failed to load member positions');
  }
  if (positionsRes.error) {
    mapDbError(positionsRes.error, 'Failed to load positions');
  }
  if (teamsRes.error) mapDbError(teamsRes.error, 'Failed to load teams');

  const teamsById = new Map((teamsRes.data ?? []).map((t) => [t.id, t]));
  const positionsById = new Map((positionsRes.data ?? []).map((p) => [p.id, p]));

  const leadsByProfileId = new Map<string, string[]>();
  for (const row of leadsRes.data ?? []) {
    const list = leadsByProfileId.get(row.profile_id);
    if (list) {
      list.push(row.team_id);
    } else {
      leadsByProfileId.set(row.profile_id, [row.team_id]);
    }
  }

  const positionsByProfileId = new Map<
    string,
    Array<{ positionId: string; isPrimary: boolean }>
  >();
  for (const row of memberPositionsRes.data ?? []) {
    const entry = { positionId: row.position_id, isPrimary: row.is_primary };
    const list = positionsByProfileId.get(row.profile_id);
    if (list) {
      list.push(entry);
    } else {
      positionsByProfileId.set(row.profile_id, [entry]);
    }
  }

  const q = filters.q?.toLowerCase();

  const filtered: MemberDirectoryItem[] = (profilesRes.data ?? [])
    .map((profileRow) => {
      const ledTeamIds = leadsByProfileId.get(profileRow.id) ?? [];
      const ledTeamSlugs: TeamSlug[] = [];
      for (const tid of ledTeamIds) {
        const team = teamsById.get(tid);
        if (team && !ledTeamSlugs.includes(team.slug)) {
          ledTeamSlugs.push(team.slug);
        }
      }

      const positions: MemberPositionSummary[] = [];
      for (const entry of positionsByProfileId.get(profileRow.id) ?? []) {
        const pos = positionsById.get(entry.positionId);
        if (!pos) continue;
        const team = teamsById.get(pos.team_id);
        if (!team) continue;
        positions.push({
          positionId: pos.id,
          teamId: team.id,
          teamSlug: team.slug,
          teamName: team.name,
          category: pos.category,
          positionName: pos.name,
          isPrimary: entry.isPrimary,
        });
      }

      return {
        profile: mapProfileRowToProfile(profileRow),
        ledTeamIds,
        ledTeamSlugs,
        positions,
      };
    })
    .filter((item) => {
      if (!canSeeNonActive && item.profile.status !== 'active') {
        return false;
      }
      if (filters.status && item.profile.status !== filters.status) {
        return false;
      }
      if (
        filters.teamId &&
        !item.positions.some((p) => p.teamId === filters.teamId) &&
        !item.ledTeamIds.includes(filters.teamId)
      ) {
        return false;
      }
      if (
        filters.positionId &&
        !item.positions.some((p) => p.positionId === filters.positionId)
      ) {
        return false;
      }
      if (q) {
        const haystack =
          `${item.profile.fullName} ${item.profile.email}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.profile.fullName.localeCompare(b.profile.fullName));

  const start = (filters.page - 1) * filters.pageSize;
  const pageItems = filtered.slice(start, start + filters.pageSize);
  const redacted =
    viewer && !viewer.canViewPhones
      ? pageItems.map((item) =>
          item.profile.id === viewer.id
            ? item
            : { ...item, profile: { ...item.profile, phone: null } },
        )
      : pageItems;

  return {
    items: redacted,
    total: filtered.length,
  };
}

export async function approveSupabaseMember(
  supabase: DbClient,
  id: string,
  actorId: string,
  positionIds?: string[],
): Promise<MemberDirectoryItem> {
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, status')
    .eq('id', id)
    .maybeSingle();

  if (profileError) mapDbError(profileError, 'Failed to load member');
  if (!profile) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }
  if (profile.status === 'active') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Member is already active.',
    );
  }

  if (positionIds && positionIds.length > 0) {
    const validIds = Array.from(new Set(positionIds));
    const { data: foundPositions, error: posError } = await supabase
      .from('positions')
      .select('id, is_active')
      .in('id', validIds);

    if (posError) mapDbError(posError, 'Failed to validate positions');
    const activeIds = new Set(
      (foundPositions ?? []).filter((p) => p.is_active).map((p) => p.id),
    );
    for (const pid of validIds) {
      if (!activeIds.has(pid)) {
        throw new ApiHttpError(
          400,
          'VALIDATION_ERROR',
          `Unknown or inactive position ID: ${pid}`,
        );
      }
    }

    const { error: deleteError } = await supabase
      .from('member_positions')
      .delete()
      .eq('profile_id', id);
    if (deleteError) {
      mapDbError(deleteError, 'Failed to clear previous positions');
    }

    const { error: insertError } = await supabase
      .from('member_positions')
      .insert(
        validIds.map((pid, idx) => ({
          profile_id: id,
          position_id: pid,
          is_primary: idx === 0,
        })),
      );
    if (insertError) {
      mapDbError(insertError, 'Failed to assign initial positions');
    }
  }

  const now = new Date().toISOString();
  const { error: updateError } = await supabase
    .from('profiles')
    .update({
      status: 'active',
      approved_by: actorId,
      approved_at: now,
      suspension_reason: null,
    })
    .eq('id', id);

  if (updateError) mapDbError(updateError, 'Failed to approve member');

  return loadMemberDirectoryItem(supabase, id);
}

export async function rejectSupabaseMember(
  supabase: DbClient,
  id: string,
  actorId: string,
  reason?: string,
): Promise<MemberDirectoryItem> {
  if (id === actorId) {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'You cannot suspend your own account.',
    );
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, status')
    .eq('id', id)
    .maybeSingle();

  if (profileError) mapDbError(profileError, 'Failed to load member');
  if (!profile) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }
  if (profile.status === 'suspended') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Member account is already suspended.',
    );
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({
      status: 'suspended',
      suspension_reason: reason?.trim() || null,
    })
    .eq('id', id);

  if (updateError) mapDbError(updateError, 'Failed to suspend member');

  return loadMemberDirectoryItem(supabase, id);
}

export async function updateSupabaseMemberRoles(
  supabase: DbClient,
  id: string,
  actorId: string,
  role: MinistryRole,
  ledTeamIds?: string[],
): Promise<MemberDirectoryItem> {
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, role, status')
    .eq('id', id)
    .maybeSingle();

  if (profileError) mapDbError(profileError, 'Failed to load member');
  if (!profile) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }

  if (
    profile.role === 'ministry_admin' &&
    profile.status === 'active' &&
    role !== 'ministry_admin'
  ) {
    const { count, error: countError } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'ministry_admin')
      .eq('status', 'active');

    if (countError) {
      mapDbError(countError, 'Failed to verify active admin count');
    }
    if ((count ?? 0) <= 1) {
      throw new ApiHttpError(
        409,
        'INVALID_STATE_TRANSITION',
        'Cannot demote the last active Ministry Admin.',
      );
    }
  }

  let nextLedTeamIds: string[] = [];
  if (role === 'team_lead') {
    const uniqueTeamIds = Array.from(new Set(ledTeamIds ?? []));
    if (uniqueTeamIds.length === 0) {
      throw new ApiHttpError(
        400,
        'VALIDATION_ERROR',
        'Team Lead role requires at least one assigned team.',
      );
    }
    const { data: teams, error: teamsError } = await supabase
      .from('teams')
      .select('id')
      .in('id', uniqueTeamIds);
    if (teamsError) mapDbError(teamsError, 'Failed to validate teams');
    const foundSet = new Set((teams ?? []).map((t) => t.id));
    for (const tid of uniqueTeamIds) {
      if (!foundSet.has(tid)) {
        throw new ApiHttpError(404, 'NOT_FOUND', `Team not found: ${tid}`);
      }
    }
    nextLedTeamIds = uniqueTeamIds;
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ role })
    .eq('id', id);
  if (updateError) mapDbError(updateError, 'Failed to update member role');

  const { error: deleteLeadsError } = await supabase
    .from('team_leads')
    .delete()
    .eq('profile_id', id);
  if (deleteLeadsError) {
    mapDbError(deleteLeadsError, 'Failed to clear previous team lead roles');
  }

  if (nextLedTeamIds.length > 0) {
    const { error: insertLeadsError } = await supabase
      .from('team_leads')
      .insert(
        nextLedTeamIds.map((teamId) => ({
          team_id: teamId,
          profile_id: id,
          assigned_by: actorId,
        })),
      );
    if (insertLeadsError) {
      mapDbError(insertLeadsError, 'Failed to assign team lead roles');
    }
  }

  return loadMemberDirectoryItem(supabase, id);
}

export async function updateSupabaseMemberPositions(
  supabase: DbClient,
  id: string,
  actor: RbacActor,
  input: UpdateMemberPositionsRequest,
): Promise<MemberDirectoryItem> {
  if (actor.role !== 'ministry_admin' && actor.role !== 'team_lead') {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Only Ministry Admins and Team Leads can edit member positions.',
    );
  }

  const [profileRes, currentPosRes, allPositionsRes, teamsRes] =
    await Promise.all([
      supabase.from('profiles').select('id, status').eq('id', id).maybeSingle(),
      supabase
        .from('member_positions')
        .select('position_id, is_primary')
        .eq('profile_id', id),
      supabase.from('positions').select('*'),
      supabase.from('teams').select('id'),
    ]);

  if (profileRes.error) mapDbError(profileRes.error, 'Failed to load member');
  if (!profileRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }
  if (currentPosRes.error) {
    mapDbError(currentPosRes.error, 'Failed to load current member positions');
  }
  if (allPositionsRes.error) {
    mapDbError(allPositionsRes.error, 'Failed to load positions');
  }
  if (teamsRes.error) mapDbError(teamsRes.error, 'Failed to load teams');

  if (profileRes.data.status !== 'active') {
    if (actor.role !== 'ministry_admin') {
      throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
    }
    if (profileRes.data.status === 'suspended') {
      throw new ApiHttpError(
        409,
        'INVALID_STATE_TRANSITION',
        'Cannot modify positions of a suspended account.',
      );
    }
  }

  const uniqueRequested = Array.from(new Set(input.positionIds));
  const posById = new Map((allPositionsRes.data ?? []).map((p) => [p.id, p]));
  const teamIds = new Set((teamsRes.data ?? []).map((t) => t.id));
  const currentEntries = (currentPosRes.data ?? []).map((entry) => ({
    positionId: entry.position_id,
    isPrimary: entry.is_primary,
  }));

  for (const pid of uniqueRequested) {
    const pos = posById.get(pid);
    if (!pos) {
      throw new ApiHttpError(
        400,
        'VALIDATION_ERROR',
        `Unknown position ID: ${pid}`,
      );
    }
    if (!pos.is_active) {
      throw new ApiHttpError(
        400,
        'VALIDATION_ERROR',
        `Position "${pos.name}" is archived and cannot be assigned.`,
      );
    }
  }

  let finalPositionIds: string[];

  if (input.teamId) {
    if (!teamIds.has(input.teamId)) {
      throw new ApiHttpError(404, 'NOT_FOUND', 'Team not found.');
    }
    if (!can(actor, 'member_position:manage', { teamId: input.teamId })) {
      throw new ApiHttpError(
        403,
        actor.role === 'team_lead' ? 'FORBIDDEN_TEAM_SCOPE' : 'FORBIDDEN_ROLE',
        'You do not have permission to edit positions for this team.',
      );
    }
    for (const pid of uniqueRequested) {
      const pos = posById.get(pid);
      if (pos && pos.team_id !== input.teamId) {
        throw new ApiHttpError(
          actor.role === 'team_lead' ? 403 : 400,
          actor.role === 'team_lead'
            ? 'FORBIDDEN_TEAM_SCOPE'
            : 'VALIDATION_ERROR',
          `Position "${pos.name}" does not belong to the specified team.`,
        );
      }
    }
    const preserved = currentEntries
      .filter((entry) => posById.get(entry.positionId)?.team_id !== input.teamId)
      .map((entry) => entry.positionId);
    finalPositionIds = [...preserved, ...uniqueRequested];
  } else if (actor.role === 'ministry_admin') {
    finalPositionIds = uniqueRequested;
  } else {
    const currentSet = new Set(currentEntries.map((entry) => entry.positionId));
    const requestedSet = new Set(uniqueRequested);
    const touchedIds = new Set([...currentSet, ...requestedSet]);

    for (const pid of touchedIds) {
      if (currentSet.has(pid) !== requestedSet.has(pid)) {
        const pos = posById.get(pid);
        if (!pos || !actor.ledTeamIds.includes(pos.team_id)) {
          throw new ApiHttpError(
            403,
            'FORBIDDEN_TEAM_SCOPE',
            'Cannot modify position outside your led team(s).',
          );
        }
      }
    }
    finalPositionIds = uniqueRequested;
  }

  const prevPrimary = currentEntries.find((p) => p.isPrimary)?.positionId;
  if (actor.role === 'team_lead' && input.primaryPositionId) {
    const requestedPrimary = posById.get(input.primaryPositionId);
    if (
      !requestedPrimary ||
      !actor.ledTeamIds.includes(requestedPrimary.team_id)
    ) {
      throw new ApiHttpError(
        403,
        'FORBIDDEN_TEAM_SCOPE',
        'Team Leads can only set a primary position belonging to their own team.',
      );
    }
    const prevPrimaryPos = prevPrimary ? posById.get(prevPrimary) : undefined;
    if (
      prevPrimaryPos &&
      prevPrimary !== input.primaryPositionId &&
      !actor.ledTeamIds.includes(prevPrimaryPos.team_id)
    ) {
      throw new ApiHttpError(
        403,
        'FORBIDDEN_TEAM_SCOPE',
        'Only Ministry Admins can replace a primary position belonging to another team.',
      );
    }
  }

  const primaryId =
    input.primaryPositionId && finalPositionIds.includes(input.primaryPositionId)
      ? input.primaryPositionId
      : prevPrimary && finalPositionIds.includes(prevPrimary)
        ? prevPrimary
        : (finalPositionIds[0] ?? null);

  const diff = computeMemberPositionDiff(
    currentEntries,
    finalPositionIds,
    primaryId,
  );

  if (diff.toDelete.length > 0) {
    const { error } = await supabase
      .from('member_positions')
      .delete()
      .eq('profile_id', id)
      .in('position_id', diff.toDelete);
    if (error) mapDbError(error, 'Failed to remove member positions');
  }

  if (diff.toInsert.length > 0) {
    const { error } = await supabase.from('member_positions').insert(
      diff.toInsert.map((entry) => ({
        profile_id: id,
        position_id: entry.positionId,
        is_primary: entry.isPrimary,
      })),
    );
    if (error) mapDbError(error, 'Failed to add member positions');
  }

  for (const entry of diff.toUpdatePrimary) {
    const { error } = await supabase
      .from('member_positions')
      .update({ is_primary: entry.isPrimary })
      .eq('profile_id', id)
      .eq('position_id', entry.positionId);
    if (error) mapDbError(error, 'Failed to update primary position');
  }

  return loadMemberDirectoryItem(supabase, id);
}

export async function listSupabaseInvites(supabase: DbClient): Promise<Invite[]> {
  const { data: invites, error } = await supabase
    .from('invites')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) mapDbError(error, 'Failed to load invites');

  const creatorIds = Array.from(new Set((invites ?? []).map((inv) => inv.created_by)));
  const creatorNames = new Map<string, string>();
  if (creatorIds.length > 0) {
    const { data: creators, error: creatorError } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', creatorIds);
    if (creatorError) {
      mapDbError(creatorError, 'Failed to load invite creators');
    }
    for (const creator of creators ?? []) {
      creatorNames.set(creator.id, creator.full_name);
    }
  }

  return (invites ?? []).map((inv) =>
    buildInviteDto(inv, creatorNames.get(inv.created_by) ?? 'Ministry Admin'),
  );
}

export async function createSupabaseInvite(
  supabase: DbClient,
  actorId: string,
  input: CreateInviteRequest,
): Promise<Invite> {
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000,
  );

  let ledTeamIds: string[] = [];
  if (input.assignedRole === 'team_lead') {
    const uniqueTeamIds = Array.from(new Set(input.ledTeamIds ?? []));
    if (uniqueTeamIds.length === 0) {
      throw new ApiHttpError(
        400,
        'VALIDATION_ERROR',
        'Team Lead invites require at least one assigned team.',
      );
    }
    const { data: teams, error: teamsError } = await supabase
      .from('teams')
      .select('id')
      .in('id', uniqueTeamIds);
    if (teamsError) mapDbError(teamsError, 'Failed to validate invite teams');
    const foundSet = new Set((teams ?? []).map((t) => t.id));
    for (const tid of uniqueTeamIds) {
      if (!foundSet.has(tid)) {
        throw new ApiHttpError(404, 'NOT_FOUND', `Team not found: ${tid}`);
      }
    }
    ledTeamIds = uniqueTeamIds;
  }

  const token = `paw_${crypto.randomBytes(24).toString('base64url')}`;

  const [insertRes, creatorRes] = await Promise.all([
    supabase
      .from('invites')
      .insert({
        token,
        email: input.email ?? null,
        assigned_role: input.assignedRole,
        led_team_ids: ledTeamIds,
        notes: input.notes ?? null,
        created_by: actorId,
        expires_at: expiresAt.toISOString(),
      })
      .select('*')
      .single(),
    supabase.from('profiles').select('full_name').eq('id', actorId).maybeSingle(),
  ]);

  if (insertRes.error) mapDbError(insertRes.error, 'Failed to create invite');

  return buildInviteDto(
    insertRes.data,
    creatorRes.data?.full_name ?? 'Ministry Admin',
  );
}

export async function deleteSupabaseInvite(
  supabase: DbClient,
  id: string,
): Promise<{ deleted: true; id: string }> {
  const { data: invite, error: fetchError } = await supabase
    .from('invites')
    .select('id, used_at')
    .eq('id', id)
    .maybeSingle();

  if (fetchError) mapDbError(fetchError, 'Failed to load invite');
  if (!invite) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Invite not found.');
  }
  if (invite.used_at) {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Cannot delete an invite that has already been redeemed.',
    );
  }

  const { error: deleteError } = await supabase
    .from('invites')
    .delete()
    .eq('id', id);
  if (deleteError) mapDbError(deleteError, 'Failed to delete invite');

  return { deleted: true, id };
}

export async function previewSupabaseInvite(token: string): Promise<InvitePreview> {
  if (!getSupabaseServiceRoleKey()) {
    throw new ApiHttpError(
      503,
      'INTERNAL_ERROR',
      'SUPABASE_SERVICE_ROLE_KEY is required for live invite preview.',
    );
  }

  const adminClient = createAdminSupabaseClient();
  const { data, error } = await adminClient
    .from('invites')
    .select('token, assigned_role, email, notes, used_at, expires_at')
    .eq('token', token)
    .maybeSingle();

  if (error) mapDbError(error, 'Failed to preview invite');
  if (!data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Invite link not found.');
  }

  return {
    token: data.token,
    assignedRole: data.assigned_role,
    emailHint: maskInviteEmail(data.email),
    notes: data.notes,
    status: computeInviteStatus(data),
    expiresAt: toIsoTimestamp(data.expires_at),
  };
}

export async function acceptSupabaseInvite(
  token: string,
  memberId: string,
): Promise<MemberDirectoryItem> {
  if (!getSupabaseServiceRoleKey()) {
    throw new ApiHttpError(
      503,
      'INTERNAL_ERROR',
      'SUPABASE_SERVICE_ROLE_KEY is required for live invite redemption.',
    );
  }

  const adminClient = createAdminSupabaseClient();

  const [inviteRes, memberRes] = await Promise.all([
    adminClient.from('invites').select('*').eq('token', token).maybeSingle(),
    adminClient
      .from('profiles')
      .select('id, email, role, status')
      .eq('id', memberId)
      .maybeSingle(),
  ]);

  if (inviteRes.error) mapDbError(inviteRes.error, 'Failed to load invite');
  if (!inviteRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Invite link not found.');
  }

  const invite = inviteRes.data;
  const status = computeInviteStatus(invite);
  if (status === 'used') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'This invite link has already been used.',
    );
  }
  if (status === 'expired') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'This invite link has expired.',
    );
  }

  if (memberRes.error) mapDbError(memberRes.error, 'Failed to load account');
  if (!memberRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Account not found.');
  }
  const member = memberRes.data;
  if (
    invite.email &&
    invite.email.toLowerCase() !== member.email.toLowerCase()
  ) {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'This invite link is restricted to a different email address.',
    );
  }

  const now = new Date().toISOString();
  const { data: claimed, error: claimError } = await adminClient
    .from('invites')
    .update({ used_by: memberId, used_at: now })
    .eq('id', invite.id)
    .is('used_at', null)
    .gt('expires_at', now)
    .select('id')
    .maybeSingle();

  if (claimError) mapDbError(claimError, 'Failed to redeem invite');
  if (!claimed) {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'This invite link is no longer available.',
    );
  }

  const nextRole = promoteRoleByRank(member.role, invite.assigned_role);
  const { error: updateProfileError } = await adminClient
    .from('profiles')
    .update({
      role: nextRole,
      status: 'active',
      suspension_reason: null,
    })
    .eq('id', memberId);

  if (updateProfileError) {
    mapDbError(updateProfileError, 'Failed to activate invited account');
  }

  if (nextRole === 'team_lead' && invite.led_team_ids.length > 0) {
    const { error: leadError } = await adminClient.from('team_leads').upsert(
      invite.led_team_ids.map((teamId) => ({
        team_id: teamId,
        profile_id: memberId,
        assigned_by: invite.created_by,
      })),
      { onConflict: 'team_id,profile_id', ignoreDuplicates: true },
    );
    if (leadError) {
      mapDbError(leadError, 'Failed to assign invited team lead role');
    }
  }

  return loadMemberDirectoryItem(adminClient, memberId);
}
