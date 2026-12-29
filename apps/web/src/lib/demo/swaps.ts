import crypto from 'node:crypto';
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
import { checkDemoServiceConflicts, getDemoServiceDetail } from './scheduling';
import {
  getInternalDemoStore,
  type DemoAssignmentRecord,
  type DemoServiceRecord,
  type DemoStoreState,
  type DemoSwapRecord,
  type DemoTeamRecord,
} from './store';
import type { Position } from '@paw/shared';

interface SwapIndexes {
  assignmentsById: Map<string, DemoAssignmentRecord>;
  servicesById: Map<string, DemoServiceRecord>;
  positionsById: Map<string, Position>;
  teamsById: Map<string, DemoTeamRecord>;
  membersById: Map<string, DemoStoreState['members'][number]>;
}

function buildSwapIndexes(store: DemoStoreState): SwapIndexes {
  return {
    assignmentsById: new Map(store.assignments.map((a) => [a.id, a])),
    servicesById: new Map(store.services.map((s) => [s.id, s])),
    positionsById: new Map(store.positions.map((p) => [p.id, p])),
    teamsById: new Map(store.teams.map((t) => [t.id, t])),
    membersById: new Map(store.members.map((m) => [m.profile.id, m])),
  };
}

function buildSwapDto(
  indexes: SwapIndexes,
  record: DemoSwapRecord,
): SwapRequest | null {
  const assignment = indexes.assignmentsById.get(record.assignmentId);
  if (!assignment) return null;
  const service = indexes.servicesById.get(assignment.serviceId);
  if (!service) return null;
  const position = indexes.positionsById.get(assignment.positionId);
  if (!position) return null;
  const team = indexes.teamsById.get(position.teamId);
  if (!team) return null;

  const requester = indexes.membersById.get(record.requesterId);
  const target = indexes.membersById.get(record.targetProfileId);
  const reviewer = record.leadReviewerId
    ? indexes.membersById.get(record.leadReviewerId)
    : undefined;

  return {
    id: record.id,
    assignmentId: record.assignmentId,
    serviceId: service.id,
    serviceTitle: service.title,
    serviceDate: service.serviceDate,
    startTime: service.startTime,
    teamId: team.id,
    teamSlug: team.slug,
    teamName: team.name,
    positionId: position.id,
    category: position.category,
    positionName: position.name,
    requesterId: record.requesterId,
    requesterName: requester?.profile.fullName ?? 'Volunteer',
    targetProfileId: record.targetProfileId,
    targetMemberName: target?.profile.fullName ?? 'Volunteer',
    status: record.status,
    reason: record.reason,
    peerNote: record.peerNote,
    peerRespondedAt: record.peerRespondedAt,
    leadReviewerId: record.leadReviewerId,
    leadReviewerName: reviewer?.profile.fullName ?? null,
    leadNote: record.leadNote,
    leadReviewedAt: record.leadReviewedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function listDemoSwaps(
  actor: RbacActor,
  query: SwapsQuery,
): SwapRequest[] {
  const store = getInternalDemoStore();
  const indexes = buildSwapIndexes(store);

  return store.swaps
    .map((record) => buildSwapDto(indexes, record))
    .filter((dto): dto is SwapRequest => dto !== null)
    .filter((dto) => {
      if (query.status && dto.status !== query.status) return false;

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

export function createDemoSwap(
  actor: RbacActor,
  input: CreateSwapRequest,
): SwapRequest {
  const store = getInternalDemoStore();
  const assignment = store.assignments.find((a) => a.id === input.assignmentId);
  if (!assignment) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Assignment not found.');
  }

  if (!can(actor, 'swap:create', { ownerId: assignment.profileId })) {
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

  const target = store.members.find(
    (m) => m.profile.id === input.targetProfileId,
  );
  if (!target || target.profile.status !== 'active') {
    throw new ApiHttpError(
      404,
      'NOT_FOUND',
      'Target teammate not found or not active.',
    );
  }

  if (assignment.status === 'declined') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Cannot request a swap for a declined assignment.',
    );
  }

  const existingOpen = store.swaps.find(
    (s) =>
      s.assignmentId === assignment.id &&
      (s.status === 'pending_peer' || s.status === 'pending_lead'),
  );
  if (existingOpen) {
    throw new ApiHttpError(
      409,
      'CONFLICT_ACTIVE_SWAP',
      'This assignment already has an active swap request.',
    );
  }

  const now = new Date().toISOString();
  const record: DemoSwapRecord = {
    id: crypto.randomUUID(),
    assignmentId: assignment.id,
    requesterId: actor.id,
    targetProfileId: input.targetProfileId,
    previousAssignmentStatus: assignment.status,
    status: 'pending_peer',
    reason: input.reason ?? null,
    peerNote: null,
    peerRespondedAt: null,
    leadReviewerId: null,
    leadNote: null,
    leadReviewedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  store.swaps.unshift(record);
  assignment.status = 'swap_requested';
  assignment.updatedAt = now;

  const dto = buildSwapDto(buildSwapIndexes(store), record);
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build swap.');
  }
  return dto;
}

export function peerRespondDemoSwap(
  swapId: string,
  actor: RbacActor,
  input: PeerRespondSwapRequest,
): SwapRequest {
  const store = getInternalDemoStore();
  const swap = store.swaps.find((s) => s.id === swapId);
  if (!swap) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Swap request not found.');
  }

  if (
    !can(actor, 'swap:peer_respond', { targetProfileId: swap.targetProfileId })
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

  const now = new Date().toISOString();
  swap.peerNote = input.peerNote ?? null;
  swap.peerRespondedAt = now;
  swap.updatedAt = now;

  if (input.action === 'accept') {
    swap.status = 'pending_lead';
  } else {
    swap.status = 'rejected';
    const assignment = store.assignments.find((a) => a.id === swap.assignmentId);
    if (assignment) {
      assignment.status = swap.previousAssignmentStatus;
      assignment.updatedAt = now;
    }
  }

  const dto = buildSwapDto(buildSwapIndexes(store), swap);
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build swap.');
  }
  return dto;
}

export function leadReviewDemoSwap(
  swapId: string,
  actor: RbacActor,
  input: LeadReviewSwapRequest,
): SwapRequest {
  const store = getInternalDemoStore();
  const swap = store.swaps.find((s) => s.id === swapId);
  if (!swap) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Swap request not found.');
  }
  const assignment = store.assignments.find((a) => a.id === swap.assignmentId);
  if (!assignment) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Assignment not found.');
  }
  const position = store.positions.find((p) => p.id === assignment.positionId);
  if (!position) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Position not found.');
  }

  if (!can(actor, 'swap:lead_review', { teamId: position.teamId })) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'swap:lead_review', {
        teamId: position.teamId,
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

  const now = new Date().toISOString();
  if (input.action === 'approve') {
    const targetMember = store.members.find(
      (m) => m.profile.id === swap.targetProfileId,
    );
    if (!targetMember || targetMember.profile.status !== 'active') {
      throw new ApiHttpError(
        409,
        'INVALID_STATE_TRANSITION',
        'Target teammate is no longer active and cannot receive this assignment.',
      );
    }

    const duplicate = store.assignments.find(
      (a) =>
        a.id !== assignment.id &&
        a.serviceId === assignment.serviceId &&
        a.positionId === assignment.positionId &&
        a.profileId === swap.targetProfileId,
    );
    if (duplicate) {
      throw new ApiHttpError(
        409,
        'CONFLICT_DUPLICATE',
        'Target teammate is already assigned to this exact role.',
      );
    }

    const conflictReport = checkDemoServiceConflicts(
      assignment.serviceId,
      swap.targetProfileId,
    );
    if (conflictReport.hasConflicts && !input.allowConflictOverride) {
      const hasBlockout = conflictReport.blockouts.length > 0;
      const primaryCode = hasBlockout
        ? 'CONFLICT_BLOCKOUT_DATE'
        : 'CONFLICT_DOUBLE_BOOKED';
      const primaryMsg = hasBlockout
        ? `${targetMember.profile.fullName} has a blockout date covering this service.`
        : `${targetMember.profile.fullName} is already assigned to another role in this service.`;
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

    assignment.profileId = swap.targetProfileId;
    assignment.status = 'confirmed';
    assignment.declineReason = null;
    assignment.conflictOverride = conflictReport.hasConflicts;
    assignment.respondedAt = now;
    assignment.updatedAt = now;
    swap.status = 'approved';
  } else {
    assignment.status = swap.previousAssignmentStatus;
    assignment.updatedAt = now;
    swap.status = 'rejected';
  }

  swap.leadReviewerId = actor.id;
  swap.leadNote = input.leadNote ?? null;
  swap.leadReviewedAt = now;
  swap.updatedAt = now;

  const dto = buildSwapDto(buildSwapIndexes(store), swap);
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build swap.');
  }
  return dto;
}

export function cancelDemoSwap(swapId: string, actor: RbacActor): SwapRequest {
  const store = getInternalDemoStore();
  const swap = store.swaps.find((s) => s.id === swapId);
  if (!swap) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Swap request not found.');
  }

  if (swap.requesterId !== actor.id && actor.role !== 'ministry_admin') {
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

  const now = new Date().toISOString();
  swap.status = 'cancelled';
  swap.updatedAt = now;

  const assignment = store.assignments.find((a) => a.id === swap.assignmentId);
  if (assignment) {
    assignment.status = swap.previousAssignmentStatus;
    assignment.updatedAt = now;
  }

  const dto = buildSwapDto(buildSwapIndexes(store), swap);
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build swap.');
  }
  return dto;
}

export function getDemoServiceShareText(
  serviceId: string,
  actor: RbacActor,
  query: ShareTextQuery,
): ShareTextData {
  const detail = getDemoServiceDetail(serviceId, actor);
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
