import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@paw/db';
import {
  can,
  formatServiceLineupForChat,
  getPermissionDenialCode,
  type CreateSwapRequest,
  type LeadReviewSwapRequest,
  type PeerRespondSwapRequest,
  type RbacActor,
  type ShareTextData,
  type ShareTextQuery,
  type SwapRequest,
  type SwapsQuery,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import { toIsoTimestamp } from './mappers';
import {
  checkSupabaseServiceConflicts,
  getSupabaseServiceDetail,
  normalizeClockTime,
} from './scheduling';

type DbClient = SupabaseClient<Database>;
type SwapRow = Database['public']['Tables']['swap_requests']['Row'];
type AssignmentRow = Database['public']['Tables']['service_assignments']['Row'];
type ServiceRow = Database['public']['Tables']['services']['Row'];
type PositionRow = Database['public']['Tables']['positions']['Row'];
type TeamRow = Database['public']['Tables']['teams']['Row'];

interface SwapIndexes {
  assignmentsById: Map<string, AssignmentRow>;
  servicesById: Map<string, ServiceRow>;
  positionsById: Map<string, PositionRow>;
  teamsById: Map<string, TeamRow>;
  profileNamesById: Map<string, string>;
}

function mapDbError(
  error: { code?: string; message: string },
  fallback: string,
): never {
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
      'CONFLICT_ACTIVE_SWAP',
      'This assignment already has an active swap request.',
    );
  }
  if (error.code === 'PGRST116') {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Requested record was not found.');
  }
  throw new ApiHttpError(500, 'INTERNAL_ERROR', `${fallback}: ${error.message}`);
}

function buildSwapDto(indexes: SwapIndexes, row: SwapRow): SwapRequest | null {
  const assignment = indexes.assignmentsById.get(row.assignment_id);
  if (!assignment) return null;
  const service = indexes.servicesById.get(assignment.service_id);
  if (!service) return null;
  const position = indexes.positionsById.get(assignment.position_id);
  if (!position) return null;
  const team = indexes.teamsById.get(position.team_id);
  if (!team) return null;

  return {
    id: row.id,
    assignmentId: row.assignment_id,
    serviceId: service.id,
    serviceTitle: service.title,
    serviceDate: service.service_date,
    startTime: normalizeClockTime(service.start_time) ?? service.start_time,
    teamId: team.id,
    teamSlug: team.slug,
    teamName: team.name,
    positionId: position.id,
    category: position.category,
    positionName: position.name,
    requesterId: row.requester_id,
    requesterName: indexes.profileNamesById.get(row.requester_id) ?? 'Volunteer',
    targetProfileId: row.target_profile_id,
    targetMemberName:
      indexes.profileNamesById.get(row.target_profile_id) ?? 'Volunteer',
    status: row.status,
    reason: row.reason,
    peerNote: row.peer_note,
    peerRespondedAt: row.peer_responded_at
      ? toIsoTimestamp(row.peer_responded_at)
      : null,
    leadReviewerId: row.lead_reviewer_id,
    leadReviewerName: row.lead_reviewer_id
      ? (indexes.profileNamesById.get(row.lead_reviewer_id) ?? null)
      : null,
    leadNote: row.lead_note,
    leadReviewedAt: row.lead_reviewed_at
      ? toIsoTimestamp(row.lead_reviewed_at)
      : null,
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

async function loadSwapIndexes(
  supabase: DbClient,
  swaps: SwapRow[],
): Promise<SwapIndexes> {
  if (swaps.length === 0) {
    return {
      assignmentsById: new Map(),
      servicesById: new Map(),
      positionsById: new Map(),
      teamsById: new Map(),
      profileNamesById: new Map(),
    };
  }

  const assignmentIds = Array.from(new Set(swaps.map((s) => s.assignment_id)));
  const profileIds = Array.from(
    new Set(
      swaps.flatMap((s) =>
        s.lead_reviewer_id
          ? [s.requester_id, s.target_profile_id, s.lead_reviewer_id]
          : [s.requester_id, s.target_profile_id],
      ),
    ),
  );

  const [assignmentsRes, positionsRes, teamsRes, profilesRes] =
    await Promise.all([
      supabase
        .from('service_assignments')
        .select('*')
        .in('id', assignmentIds),
      supabase.from('positions').select('*'),
      supabase.from('teams').select('*'),
      supabase.from('profiles').select('id, full_name').in('id', profileIds),
    ]);

  if (assignmentsRes.error) {
    mapDbError(assignmentsRes.error, 'Failed to load swap assignments');
  }
  if (positionsRes.error) {
    mapDbError(positionsRes.error, 'Failed to load positions');
  }
  if (teamsRes.error) mapDbError(teamsRes.error, 'Failed to load teams');
  if (profilesRes.error) {
    mapDbError(profilesRes.error, 'Failed to load swap participants');
  }

  const assignments = assignmentsRes.data ?? [];
  const serviceIds = Array.from(new Set(assignments.map((a) => a.service_id)));
  const servicesRes =
    serviceIds.length > 0
      ? await supabase.from('services').select('*').in('id', serviceIds)
      : { data: [] as ServiceRow[], error: null };

  if (servicesRes.error) {
    mapDbError(servicesRes.error, 'Failed to load swap services');
  }

  return {
    assignmentsById: new Map(assignments.map((a) => [a.id, a])),
    servicesById: new Map((servicesRes.data ?? []).map((s) => [s.id, s])),
    positionsById: new Map((positionsRes.data ?? []).map((p) => [p.id, p])),
    teamsById: new Map((teamsRes.data ?? []).map((t) => [t.id, t])),
    profileNamesById: new Map(
      (profilesRes.data ?? []).map((p) => [p.id, p.full_name]),
    ),
  };
}

async function hydrateSingleSwap(
  supabase: DbClient,
  row: SwapRow,
): Promise<SwapRequest> {
  const indexes = await loadSwapIndexes(supabase, [row]);
  const dto = buildSwapDto(indexes, row);
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build swap.');
  }
  return dto;
}

export async function listSupabaseSwaps(
  supabase: DbClient,
  actor: RbacActor,
  query: SwapsQuery,
): Promise<SwapRequest[]> {
  let dbQuery = supabase
    .from('swap_requests')
    .select('*')
    .order('updated_at', { ascending: false });

  if (query.status) {
    dbQuery = dbQuery.eq('status', query.status);
  }
  if (query.scope === 'mine') {
    dbQuery = dbQuery.eq('requester_id', actor.id);
  } else if (query.scope === 'incoming') {
    dbQuery = dbQuery.eq('target_profile_id', actor.id);
  } else if (query.scope === 'lead_queue') {
    dbQuery = dbQuery.eq('status', 'pending_lead');
  }

  const { data: swaps, error } = await dbQuery;
  if (error) mapDbError(error, 'Failed to load swap requests');

  const rows = swaps ?? [];
  const indexes = await loadSwapIndexes(supabase, rows);

  return rows
    .map((row) => buildSwapDto(indexes, row))
    .filter((dto): dto is SwapRequest => dto !== null)
    .filter((dto) => {
      const isMine = dto.requesterId === actor.id;
      const isIncoming = dto.targetProfileId === actor.id;
      const canReviewTeam = can(actor, 'swap:lead_review', {
        teamId: dto.teamId,
      });

      if (query.scope === 'mine') return isMine;
      if (query.scope === 'incoming') return isIncoming;
      if (query.scope === 'lead_queue') {
        return canReviewTeam && dto.status === 'pending_lead';
      }
      return isMine || isIncoming || canReviewTeam;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createSupabaseSwap(
  supabase: DbClient,
  actor: RbacActor,
  input: CreateSwapRequest,
): Promise<SwapRequest> {
  const [assignmentRes, targetRes, existingOpenRes] = await Promise.all([
    supabase
      .from('service_assignments')
      .select('id, profile_id, status')
      .eq('id', input.assignmentId)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select('id, status')
      .eq('id', input.targetProfileId)
      .maybeSingle(),
    supabase
      .from('swap_requests')
      .select('id')
      .eq('assignment_id', input.assignmentId)
      .in('status', ['pending_peer', 'pending_lead'])
      .maybeSingle(),
  ]);

  if (assignmentRes.error) {
    mapDbError(assignmentRes.error, 'Failed to load assignment');
  }
  if (!assignmentRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Assignment not found.');
  }
  if (!can(actor, 'swap:create', { ownerId: assignmentRes.data.profile_id })) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Only the assigned volunteer can request a swap for this slot.',
    );
  }
  if (input.targetProfileId === actor.id) {
    throw new ApiHttpError(
      400,
      'VALIDATION_ERROR',
      'You cannot request a swap with yourself.',
    );
  }
  if (targetRes.error) mapDbError(targetRes.error, 'Failed to load teammate');
  if (!targetRes.data || targetRes.data.status !== 'active') {
    throw new ApiHttpError(
      404,
      'NOT_FOUND',
      'Target teammate not found or not active.',
    );
  }
  if (assignmentRes.data.status === 'declined') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Cannot request a swap for a declined assignment.',
    );
  }
  if (existingOpenRes.error) {
    mapDbError(existingOpenRes.error, 'Failed to check existing swaps');
  }
  if (existingOpenRes.data) {
    throw new ApiHttpError(
      409,
      'CONFLICT_ACTIVE_SWAP',
      'This assignment already has an active swap request.',
    );
  }

  // trg_sync_swap_insert atomically captures previous_assignment_status and
  // updates service_assignments.status = 'swap_requested'.
  const { data: created, error } = await supabase
    .from('swap_requests')
    .insert({
      assignment_id: input.assignmentId,
      requester_id: actor.id,
      target_profile_id: input.targetProfileId,
      status: 'pending_peer',
      reason: input.reason ?? null,
    })
    .select('*')
    .single();

  if (error) mapDbError(error, 'Failed to create swap request');
  return hydrateSingleSwap(supabase, created);
}

export async function peerRespondSupabaseSwap(
  supabase: DbClient,
  swapId: string,
  actor: RbacActor,
  input: PeerRespondSwapRequest,
): Promise<SwapRequest> {
  const { data: swap, error: fetchError } = await supabase
    .from('swap_requests')
    .select('*')
    .eq('id', swapId)
    .maybeSingle();

  if (fetchError) mapDbError(fetchError, 'Failed to load swap request');
  if (!swap) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Swap request not found.');
  }
  if (
    !can(actor, 'swap:peer_respond', { targetProfileId: swap.target_profile_id })
  ) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Only the invited teammate can accept or decline this swap.',
    );
  }
  if (swap.status !== 'pending_peer') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      `Swap request is already ${swap.status}.`,
    );
  }

  const nextStatus = input.action === 'accept' ? 'pending_lead' : 'rejected';
  const now = new Date().toISOString();

  // On rejection, trg_sync_swap_status_to_assignment restores the assignment.
  const { data: updated, error: updateError } = await supabase
    .from('swap_requests')
    .update({
      status: nextStatus,
      peer_note: input.peerNote ?? null,
      peer_responded_at: now,
    })
    .eq('id', swapId)
    .eq('status', 'pending_peer')
    .select('*')
    .maybeSingle();

  if (updateError) mapDbError(updateError, 'Failed to respond to swap request');
  if (!updated) {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Swap request is no longer pending peer response.',
    );
  }
  return hydrateSingleSwap(supabase, updated);
}

export async function leadReviewSupabaseSwap(
  supabase: DbClient,
  swapId: string,
  actor: RbacActor,
  input: LeadReviewSwapRequest,
): Promise<SwapRequest> {
  const { data: swap, error: swapError } = await supabase
    .from('swap_requests')
    .select('*')
    .eq('id', swapId)
    .maybeSingle();

  if (swapError) mapDbError(swapError, 'Failed to load swap request');
  if (!swap) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Swap request not found.');
  }

  const { data: assignment, error: assignmentError } = await supabase
    .from('service_assignments')
    .select('*')
    .eq('id', swap.assignment_id)
    .maybeSingle();

  if (assignmentError) mapDbError(assignmentError, 'Failed to load assignment');
  if (!assignment) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Assignment not found.');
  }

  const { data: position, error: posError } = await supabase
    .from('positions')
    .select('id, team_id')
    .eq('id', assignment.position_id)
    .maybeSingle();

  if (posError) mapDbError(posError, 'Failed to load position');
  if (!position) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Position not found.');
  }

  if (!can(actor, 'swap:lead_review', { teamId: position.team_id })) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'swap:lead_review', {
        teamId: position.team_id,
      }),
      'Only the Ministry Admin or the Team Lead for this position can review this swap.',
    );
  }
  if (swap.status !== 'pending_lead') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      `Swap must be pending_lead before Team Lead review (current: ${swap.status}).`,
    );
  }

  if (input.action === 'approve') {
    const [targetRes, duplicateRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name, status')
        .eq('id', swap.target_profile_id)
        .maybeSingle(),
      supabase
        .from('service_assignments')
        .select('id')
        .eq('service_id', assignment.service_id)
        .eq('position_id', assignment.position_id)
        .eq('profile_id', swap.target_profile_id)
        .neq('id', assignment.id)
        .maybeSingle(),
    ]);

    if (targetRes.error) mapDbError(targetRes.error, 'Failed to load target member');
    if (!targetRes.data || targetRes.data.status !== 'active') {
      throw new ApiHttpError(
        409,
        'INVALID_STATE_TRANSITION',
        'Target teammate is no longer active and cannot receive this assignment.',
      );
    }
    if (duplicateRes.error) {
      mapDbError(duplicateRes.error, 'Failed to check duplicate assignment');
    }
    if (duplicateRes.data) {
      throw new ApiHttpError(
        409,
        'CONFLICT_DUPLICATE',
        'Target teammate is already assigned to this exact role.',
      );
    }

    const conflictReport = await checkSupabaseServiceConflicts(
      supabase,
      assignment.service_id,
      swap.target_profile_id,
      undefined,
      undefined,
      assignment.id,
    );
    if (conflictReport.hasConflicts && !input.allowConflictOverride) {
      const hasBlockout = conflictReport.blockouts.length > 0;
      const primaryCode = hasBlockout
        ? 'CONFLICT_BLOCKOUT_DATE'
        : 'CONFLICT_DOUBLE_BOOKED';
      const primaryMsg = hasBlockout
        ? `${targetRes.data.full_name} has a blockout date covering this service.`
        : `${targetRes.data.full_name} is already assigned to another role in this service.`;
      throw new ApiHttpError(
        409,
        primaryCode,
        primaryMsg,
        conflictReport.warnings.map((w) => ({
          field: 'targetProfileId',
          code: w.code,
          message: w.message,
          context: {
            canOverride: true,
            kind: w.kind,
            relatedId: w.relatedId,
          },
        })),
      );
    }

    const { error: overrideError } = await supabase
      .from('service_assignments')
      .update({ conflict_override: conflictReport.hasConflicts })
      .eq('id', assignment.id);
    if (overrideError) {
      mapDbError(overrideError, 'Failed to update assignment conflict override');
    }
  }

  const nextStatus = input.action === 'approve' ? 'approved' : 'rejected';
  const now = new Date().toISOString();

  // trg_sync_swap_status_to_assignment atomically reassigns/confirms on approve,
  // or restores previous_assignment_status on reject.
  const { data: updated, error: updateError } = await supabase
    .from('swap_requests')
    .update({
      status: nextStatus,
      lead_reviewer_id: actor.id,
      lead_note: input.leadNote ?? null,
      lead_reviewed_at: now,
    })
    .eq('id', swapId)
    .eq('status', 'pending_lead')
    .select('*')
    .maybeSingle();

  if (updateError) mapDbError(updateError, 'Failed to review swap request');
  if (!updated) {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Swap request is no longer pending lead review.',
    );
  }
  return hydrateSingleSwap(supabase, updated);
}

export async function cancelSupabaseSwap(
  supabase: DbClient,
  swapId: string,
  actor: RbacActor,
): Promise<SwapRequest> {
  const { data: swap, error: fetchError } = await supabase
    .from('swap_requests')
    .select('*')
    .eq('id', swapId)
    .maybeSingle();

  if (fetchError) mapDbError(fetchError, 'Failed to load swap request');
  if (!swap) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Swap request not found.');
  }
  if (swap.requester_id !== actor.id && actor.role !== 'ministry_admin') {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Only the requester or a Ministry Admin can cancel this swap.',
    );
  }
  if (swap.status !== 'pending_peer' && swap.status !== 'pending_lead') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      `Cannot cancel a swap that is already ${swap.status}.`,
    );
  }

  // trg_sync_swap_status_to_assignment restores previous_assignment_status.
  const { data: updated, error: updateError } = await supabase
    .from('swap_requests')
    .update({ status: 'cancelled' })
    .eq('id', swapId)
    .in('status', ['pending_peer', 'pending_lead'])
    .select('*')
    .maybeSingle();

  if (updateError) mapDbError(updateError, 'Failed to cancel swap request');
  if (!updated) {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Swap request can no longer be cancelled.',
    );
  }
  return hydrateSingleSwap(supabase, updated);
}

export async function getSupabaseServiceShareText(
  supabase: DbClient,
  serviceId: string,
  actor: RbacActor,
  query: ShareTextQuery,
): Promise<ShareTextData> {
  const detail = await getSupabaseServiceDetail(supabase, serviceId, actor);
  const text = formatServiceLineupForChat({
    serviceTitle: detail.service.title,
    serviceDate: detail.service.serviceDate,
    startTime: detail.service.startTime,
    endTime: detail.service.endTime,
    location: detail.service.location,
    themeNotes: detail.service.themeNotes,
    rehearsalAt: detail.service.rehearsalAt,
    rehearsalNotes: detail.service.rehearsalNotes,
    assignments: detail.assignments.map((a) => ({
      teamSlug: a.teamSlug,
      teamName: a.teamName,
      category: a.category,
      positionName: a.positionName,
      memberName: a.memberName,
      status: a.status,
    })),
    format: query.format,
    includeRehearsal: query.includeRehearsal,
  });

  return {
    serviceId: detail.service.id,
    serviceTitle: detail.service.title,
    format: query.format,
    text,
  };
}
