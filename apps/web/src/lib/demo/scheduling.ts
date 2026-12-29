import crypto from 'node:crypto';
import {
  can,
  checkAssignmentConflicts,
  getPermissionDenialCode,
  type AssignmentCounts,
  type BlockoutDate,
  type BlockoutsQuery,
  type ConflictsCheckData,
  type CreateAssignmentRequest,
  type CreateBlockoutRequest,
  type CreateServiceRequest,
  type Position,
  type RbacActor,
  type RespondAssignmentRequest,
  type ServiceAssignment,
  type ServiceDetail,
  type ServicesQuery,
  type ServiceStatus,
  type ServiceSummary,
  type UpdateServiceRequest,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import {
  getInternalDemoStore,
  type DemoAssignmentRecord,
  type DemoBlockoutRecord,
  type DemoServiceRecord,
  type DemoStoreState,
  type DemoTeamRecord,
} from './store';

export interface SchedulingIndexes {
  positionsById: Map<string, Position>;
  teamsById: Map<string, DemoTeamRecord>;
  membersById: Map<string, DemoStoreState['members'][number]>;
  assignmentsByServiceId: Map<string, DemoAssignmentRecord[]>;
  blockoutsByProfileId: Map<string, DemoBlockoutRecord[]>;
}

export function buildSchedulingIndexes(
  store: DemoStoreState,
): SchedulingIndexes {
  const positionsById = new Map(store.positions.map((p) => [p.id, p]));
  const teamsById = new Map(store.teams.map((t) => [t.id, t]));
  const membersById = new Map(store.members.map((m) => [m.profile.id, m]));

  const assignmentsByServiceId = new Map<string, DemoAssignmentRecord[]>();
  for (const asn of store.assignments) {
    const bucket = assignmentsByServiceId.get(asn.serviceId);
    if (bucket) {
      bucket.push(asn);
    } else {
      assignmentsByServiceId.set(asn.serviceId, [asn]);
    }
  }

  const blockoutsByProfileId = new Map<string, DemoBlockoutRecord[]>();
  for (const blk of store.blockouts) {
    const bucket = blockoutsByProfileId.get(blk.profileId);
    if (bucket) {
      bucket.push(blk);
    } else {
      blockoutsByProfileId.set(blk.profileId, [blk]);
    }
  }

  return {
    positionsById,
    teamsById,
    membersById,
    assignmentsByServiceId,
    blockoutsByProfileId,
  };
}

function buildAssignmentDto(
  indexes: SchedulingIndexes,
  service: DemoServiceRecord,
  record: DemoAssignmentRecord,
  existingServiceAssignments: Array<{
    id: string;
    profileId: string;
    status: DemoAssignmentRecord['status'];
    positionLabel: string;
  }>,
  viewer: { actorId: string; canViewAllBlockouts: boolean },
): ServiceAssignment | null {
  const pos = indexes.positionsById.get(record.positionId);
  if (!pos) return null;
  const team = indexes.teamsById.get(pos.teamId);
  if (!team) return null;
  const member = indexes.membersById.get(record.profileId);
  if (!member) return null;

  const canSeePrivateDetails =
    viewer.canViewAllBlockouts || record.profileId === viewer.actorId;
  const conflictReport =
    canSeePrivateDetails && record.status !== 'declined'
      ? checkAssignmentConflicts({
          serviceDate: service.serviceDate,
          profileId: record.profileId,
          ignoreAssignmentId: record.id,
          existingServiceAssignments,
          memberBlockouts:
            indexes.blockoutsByProfileId.get(record.profileId) ?? [],
        })
      : { warnings: [] };

  return {
    id: record.id,
    serviceId: record.serviceId,
    positionId: record.positionId,
    teamId: team.id,
    teamSlug: team.slug,
    teamName: team.name,
    category: pos.category,
    positionName: pos.name,
    profileId: record.profileId,
    memberName: member.profile.fullName,
    memberEmail: member.profile.email,
    status: record.status,
    notes: record.notes,
    declineReason: canSeePrivateDetails ? record.declineReason : null,
    conflictOverride: record.conflictOverride,
    respondedAt: record.respondedAt,
    conflicts: conflictReport.warnings,
  };
}

function buildCounts(assignments: ServiceAssignment[]): AssignmentCounts {
  return {
    total: assignments.length,
    confirmed: assignments.filter((a) => a.status === 'confirmed').length,
    pending: assignments.filter(
      (a) => a.status === 'pending' || a.status === 'swap_requested',
    ).length,
    declined: assignments.filter((a) => a.status === 'declined').length,
  };
}

export function buildServiceSummaryIndexed(
  indexes: SchedulingIndexes,
  service: DemoServiceRecord,
  actor: RbacActor,
): { summary: ServiceSummary; assignments: ServiceAssignment[] } {
  const serviceRecords = indexes.assignmentsByServiceId.get(service.id) ?? [];
  const existingServiceAssignments = serviceRecords.map((a) => {
    const p = indexes.positionsById.get(a.positionId);
    return {
      id: a.id,
      profileId: a.profileId,
      status: a.status,
      positionLabel: p ? `${p.category}: ${p.name}` : 'Unknown Position',
    };
  });
  const viewer = {
    actorId: actor.id,
    canViewAllBlockouts: can(actor, 'blockout:view_all'),
  };

  const assignments = serviceRecords
    .map((a) =>
      buildAssignmentDto(
        indexes,
        service,
        a,
        existingServiceAssignments,
        viewer,
      ),
    )
    .filter((item): item is ServiceAssignment => item !== null)
    .sort(
      (a, b) =>
        a.teamName.localeCompare(b.teamName) ||
        a.positionName.localeCompare(b.positionName),
    );

  return {
    summary: {
      id: service.id,
      title: service.title,
      serviceType: service.serviceType,
      serviceDate: service.serviceDate,
      startTime: service.startTime,
      endTime: service.endTime,
      location: service.location,
      rehearsalAt: service.rehearsalAt,
      rehearsalNotes: service.rehearsalNotes,
      themeNotes: service.themeNotes,
      status: service.status,
      templateId: service.templateId,
      publishedAt: service.publishedAt,
      createdAt: service.createdAt,
      updatedAt: service.updatedAt,
      assignmentCounts: buildCounts(assignments),
      myAssignments: assignments.filter((a) => a.profileId === actor.id),
    },
    assignments,
  };
}

export function listDemoServices(
  actor: RbacActor,
  query: ServicesQuery,
): ServiceSummary[] {
  const store = getInternalDemoStore();
  const indexes = buildSchedulingIndexes(store);
  const canSeeDrafts = can(actor, 'service:edit');

  return store.services
    .filter((svc) => {
      if (!canSeeDrafts && svc.status !== 'published' && svc.status !== 'completed') {
        return false;
      }
      if (query.status && svc.status !== query.status) return false;
      if (query.from && svc.serviceDate < query.from) return false;
      if (query.to && svc.serviceDate > query.to) return false;
      return true;
    })
    .sort(
      (a, b) =>
        a.serviceDate.localeCompare(b.serviceDate) ||
        a.startTime.localeCompare(b.startTime),
    )
    .map((svc) => buildServiceSummaryIndexed(indexes, svc, actor).summary);
}

export function getDemoServiceDetail(
  serviceId: string,
  actor: RbacActor,
): ServiceDetail {
  const store = getInternalDemoStore();
  const service = store.services.find((s) => s.id === serviceId);
  if (!service) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  if (
    !can(actor, 'service:edit') &&
    service.status !== 'published' &&
    service.status !== 'completed'
  ) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Draft or cancelled services are only visible to Team Leads and Admins.',
    );
  }

  const indexes = buildSchedulingIndexes(store);
  const { summary, assignments } = buildServiceSummaryIndexed(
    indexes,
    service,
    actor,
  );
  const conflictsCount = assignments.filter((a) => a.conflicts.length > 0).length;

  return {
    service: summary,
    assignments,
    conflictsCount,
  };
}

export function createDemoService(
  actorId: string,
  input: CreateServiceRequest,
): ServiceSummary {
  const store = getInternalDemoStore();
  const template = input.templateId
    ? store.templates.find((t) => t.id === input.templateId)
    : undefined;
  if (input.templateId && !template) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }

  const now = new Date().toISOString();
  const serviceId = crypto.randomUUID();
  const created: DemoServiceRecord = {
    id: serviceId,
    title: input.title,
    serviceType: input.serviceType,
    serviceDate: input.serviceDate,
    startTime: input.startTime,
    endTime: input.endTime ?? null,
    location: input.location,
    rehearsalAt: input.rehearsalAt ?? null,
    rehearsalNotes: input.rehearsalNotes ?? null,
    themeNotes: input.themeNotes ?? null,
    status: input.status,
    templateId: input.templateId ?? null,
    publishedAt: input.status === 'published' ? now : null,
    createdBy: actorId,
    createdAt: now,
    updatedAt: now,
  };
  store.services.push(created);

  if (template) {
    const sortedItems = [...template.items].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    );
    sortedItems.forEach((tplItem, idx) => {
      store.runOfShowItems.push({
        id: crypto.randomUUID(),
        serviceId,
        sortOrder: idx + 1,
        itemType: tplItem.itemType,
        title: tplItem.title,
        durationSeconds: tplItem.durationSeconds,
        songId: null,
        songKeyOverride: null,
        assigneeLabel: tplItem.assigneeLabel,
        cueMusic: tplItem.cueMusic,
        cueTech: tplItem.cueTech,
        cuePresentor: tplItem.cuePresentor,
        cueUsher: tplItem.cueUsher,
      });
    });
  }

  return buildServiceSummaryIndexed(buildSchedulingIndexes(store), created, {
    id: actorId,
    role: 'ministry_admin',
    status: 'active',
    ledTeamIds: [],
    ledTeamSlugs: [],
  }).summary;
}

export function updateDemoService(
  serviceId: string,
  actorId: string,
  input: UpdateServiceRequest,
): ServiceSummary {
  const store = getInternalDemoStore();
  const service = store.services.find((s) => s.id === serviceId);
  if (!service) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }

  const nextStart = input.startTime ?? service.startTime;
  const nextEnd = input.endTime !== undefined ? input.endTime : service.endTime;
  if (nextEnd && nextEnd <= nextStart) {
    throw new ApiHttpError(
      400,
      'VALIDATION_ERROR',
      'End time must be later than start time.',
    );
  }

  const now = new Date().toISOString();
  if (input.title !== undefined) service.title = input.title;
  if (input.serviceType !== undefined) service.serviceType = input.serviceType;
  if (input.serviceDate !== undefined) service.serviceDate = input.serviceDate;
  service.startTime = nextStart;
  service.endTime = nextEnd;
  if (input.location !== undefined) service.location = input.location;
  if (input.rehearsalAt !== undefined) service.rehearsalAt = input.rehearsalAt;
  if (input.rehearsalNotes !== undefined) {
    service.rehearsalNotes = input.rehearsalNotes;
  }
  if (input.themeNotes !== undefined) service.themeNotes = input.themeNotes;
  if (input.status !== undefined) {
    service.status = input.status;
    if (input.status === 'published' && !service.publishedAt) {
      service.publishedAt = now;
    }
  }
  service.updatedAt = now;

  return buildServiceSummaryIndexed(buildSchedulingIndexes(store), service, {
    id: actorId,
    role: 'ministry_admin',
    status: 'active',
    ledTeamIds: [],
    ledTeamSlugs: [],
  }).summary;
}

export function assertCanPublishOrCancelService(
  actor: RbacActor,
  serviceId: string | null,
  nextStatus: ServiceStatus,
): void {
  if (actor.role === 'ministry_admin') {
    return;
  }

  const store = getInternalDemoStore();
  const existing = serviceId
    ? store.services.find((s) => s.id === serviceId)
    : undefined;
  if (serviceId && !existing) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }

  if (
    existing &&
    (existing.status === 'cancelled' || existing.status === 'completed') &&
    nextStatus !== existing.status
  ) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      `Only Ministry Admins can reopen or change a ${existing.status} service.`,
    );
  }

  const canPublishAnyLedTeam = actor.ledTeamIds.some((tid) =>
    can(actor, 'service:publish', { teamId: tid }),
  );
  if (!canPublishAnyLedTeam) {
    throw new ApiHttpError(
      403,
      actor.role === 'team_lead' ? 'FORBIDDEN_TEAM_SCOPE' : 'FORBIDDEN_ROLE',
      `You do not have permission to mark a service as ${nextStatus}.`,
    );
  }

  const requiresExclusiveTeamScope =
    serviceId !== null &&
    (nextStatus === 'cancelled' ||
      nextStatus === 'completed' ||
      (nextStatus === 'draft' && existing?.status === 'published'));

  if (requiresExclusiveTeamScope && serviceId) {
    const hasOtherTeamAssignments = store.assignments.some((a) => {
      if (a.serviceId !== serviceId || a.status === 'declined') return false;
      const pos = store.positions.find((p) => p.id === a.positionId);
      return pos ? !actor.ledTeamIds.includes(pos.teamId) : false;
    });
    if (hasOtherTeamAssignments) {
      throw new ApiHttpError(
        403,
        'FORBIDDEN_TEAM_SCOPE',
        `Only Ministry Admins can change status to "${nextStatus}" on services with assignments from other teams.`,
      );
    }
  }
}

export function deleteDemoService(serviceId: string): {
  deleted: true;
  id: string;
} {
  const store = getInternalDemoStore();
  const idx = store.services.findIndex((s) => s.id === serviceId);
  if (idx === -1) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  const removedAssignmentIds = new Set(
    store.assignments
      .filter((a) => a.serviceId === serviceId)
      .map((a) => a.id),
  );
  store.services.splice(idx, 1);
  store.assignments = store.assignments.filter((a) => a.serviceId !== serviceId);
  store.runOfShowItems = store.runOfShowItems.filter(
    (item) => item.serviceId !== serviceId,
  );
  store.swaps = store.swaps.filter(
    (swap) => !removedAssignmentIds.has(swap.assignmentId),
  );
  return { deleted: true, id: serviceId };
}

export function checkDemoServiceConflicts(
  serviceId: string,
  profileId: string,
  actor?: RbacActor,
  positionId?: string,
): ConflictsCheckData {
  const store = getInternalDemoStore();
  const service = store.services.find((s) => s.id === serviceId);
  if (!service) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  if (positionId) {
    const position = store.positions.find((p) => p.id === positionId);
    if (!position) {
      throw new ApiHttpError(404, 'NOT_FOUND', 'Position not found.');
    }
    if (actor && !can(actor, 'assignment:manage', { teamId: position.teamId })) {
      throw new ApiHttpError(
        403,
        getPermissionDenialCode(actor, 'assignment:manage', {
          teamId: position.teamId,
        }),
        'You can only check position conflicts for your own team.',
      );
    }
  }
  const member = store.members.find((m) => m.profile.id === profileId);
  if (!member) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }

  const existingServiceAssignments = store.assignments
    .filter((a) => a.serviceId === service.id)
    .map((a) => {
      const p = store.positions.find((item) => item.id === a.positionId);
      return {
        id: a.id,
        profileId: a.profileId,
        status: a.status,
        positionLabel: p ? `${p.category}: ${p.name}` : 'Unknown Position',
      };
    });

  return checkAssignmentConflicts({
    serviceDate: service.serviceDate,
    profileId,
    existingServiceAssignments,
    memberBlockouts: store.blockouts,
  });
}

export function createDemoAssignment(
  serviceId: string,
  actor: RbacActor,
  input: CreateAssignmentRequest,
): ServiceAssignment {
  const store = getInternalDemoStore();
  const service = store.services.find((s) => s.id === serviceId);
  if (!service) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  const position = store.positions.find((p) => p.id === input.positionId);
  if (!position || !position.isActive) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Active position not found.');
  }
  const member = store.members.find((m) => m.profile.id === input.profileId);
  if (!member || member.profile.status !== 'active') {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Active volunteer not found.');
  }

  if (!can(actor, 'assignment:manage', { teamId: position.teamId })) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'assignment:manage', {
        teamId: position.teamId,
      }),
      'You can only manage roster assignments for your own team.',
    );
  }

  const duplicate = store.assignments.find(
    (a) =>
      a.serviceId === serviceId &&
      a.positionId === input.positionId &&
      a.profileId === input.profileId,
  );
  if (duplicate) {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      `${member.profile.fullName} is already assigned to ${position.name} for this service.`,
    );
  }

  const conflictReport = checkDemoServiceConflicts(serviceId, input.profileId);
  if (conflictReport.hasConflicts && !input.allowConflictOverride) {
    const primaryCode =
      conflictReport.blockouts.length > 0
        ? 'CONFLICT_BLOCKOUT_DATE'
        : 'CONFLICT_DOUBLE_BOOKED';
    throw new ApiHttpError(
      409,
      primaryCode,
      primaryCode === 'CONFLICT_BLOCKOUT_DATE'
        ? `${member.profile.fullName} has a blockout date covering ${service.serviceDate}.`
        : `${member.profile.fullName} is already scheduled on another role in this service.`,
      conflictReport.warnings.map((w) => ({
        field: 'profileId',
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

  const now = new Date().toISOString();
  const created: DemoAssignmentRecord = {
    id: crypto.randomUUID(),
    serviceId,
    positionId: input.positionId,
    profileId: input.profileId,
    status: 'pending',
    notes: input.notes ?? null,
    declineReason: null,
    conflictOverride: conflictReport.hasConflicts,
    assignedBy: actor.id,
    respondedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  store.assignments.push(created);

  const indexes = buildSchedulingIndexes(store);
  const existingServiceAssignments = (
    indexes.assignmentsByServiceId.get(serviceId) ?? []
  ).map((a) => {
    const p = indexes.positionsById.get(a.positionId);
    return {
      id: a.id,
      profileId: a.profileId,
      status: a.status,
      positionLabel: p ? `${p.category}: ${p.name}` : 'Unknown Position',
    };
  });
  const dto = buildAssignmentDto(
    indexes,
    service,
    created,
    existingServiceAssignments,
    {
      actorId: actor.id,
      canViewAllBlockouts: can(actor, 'blockout:view_all'),
    },
  );
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build assignment.');
  }
  return dto;
}

export function deleteDemoAssignment(
  assignmentId: string,
  actor: RbacActor,
): { deleted: true; id: string } {
  const store = getInternalDemoStore();
  const idx = store.assignments.findIndex((a) => a.id === assignmentId);
  if (idx === -1) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Assignment not found.');
  }
  const assignment = store.assignments[idx];
  const position = assignment
    ? store.positions.find((p) => p.id === assignment.positionId)
    : undefined;
  if (!position) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Position not found.');
  }
  if (!can(actor, 'assignment:manage', { teamId: position.teamId })) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'assignment:manage', {
        teamId: position.teamId,
      }),
      'You can only remove roster assignments for your own team.',
    );
  }
  store.assignments.splice(idx, 1);
  store.swaps = store.swaps.filter((swap) => swap.assignmentId !== assignmentId);
  return { deleted: true, id: assignmentId };
}

export function respondDemoAssignment(
  assignmentId: string,
  actor: RbacActor,
  input: RespondAssignmentRequest,
): ServiceAssignment {
  const store = getInternalDemoStore();
  const assignment = store.assignments.find((a) => a.id === assignmentId);
  if (!assignment) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Assignment not found.');
  }
  if (!can(actor, 'assignment:respond', { ownerId: assignment.profileId })) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Only the assigned volunteer can confirm or decline this slot.',
    );
  }
  if (assignment.status === 'swap_requested') {
    throw new ApiHttpError(
      409,
      'INVALID_STATE_TRANSITION',
      'Cannot respond to an assignment while a swap request is open. Cancel the swap first.',
    );
  }

  const now = new Date().toISOString();
  assignment.status = input.status;
  assignment.declineReason =
    input.status === 'declined' ? (input.declineReason ?? null) : null;
  assignment.respondedAt = now;
  assignment.updatedAt = now;

  const service = store.services.find((s) => s.id === assignment.serviceId);
  if (!service) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  const indexes = buildSchedulingIndexes(store);
  const existingServiceAssignments = (
    indexes.assignmentsByServiceId.get(service.id) ?? []
  ).map((a) => {
    const p = indexes.positionsById.get(a.positionId);
    return {
      id: a.id,
      profileId: a.profileId,
      status: a.status,
      positionLabel: p ? `${p.category}: ${p.name}` : 'Unknown Position',
    };
  });
  const dto = buildAssignmentDto(
    indexes,
    service,
    assignment,
    existingServiceAssignments,
    {
      actorId: actor.id,
      canViewAllBlockouts: can(actor, 'blockout:view_all'),
    },
  );
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build assignment.');
  }
  return dto;
}

function buildBlockoutDto(
  store: DemoStoreState,
  record: DemoBlockoutRecord,
): BlockoutDate {
  const member = store.members.find((m) => m.profile.id === record.profileId);
  return {
    id: record.id,
    profileId: record.profileId,
    memberName: member?.profile.fullName ?? 'Unknown Volunteer',
    startDate: record.startDate,
    endDate: record.endDate,
    reason: record.reason,
    createdAt: record.createdAt,
  };
}

export function listDemoBlockouts(
  actor: RbacActor,
  query: BlockoutsQuery,
): BlockoutDate[] {
  const store = getInternalDemoStore();
  const canViewAll = can(actor, 'blockout:view_all');

  if (!canViewAll && query.profileId && query.profileId !== actor.id) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Members can only view their own blockout dates.',
    );
  }

  return store.blockouts
    .filter((b) => {
      if (!canViewAll && b.profileId !== actor.id) return false;
      if (query.profileId && b.profileId !== query.profileId) return false;
      if (query.from && b.endDate < query.from) return false;
      if (query.to && b.startDate > query.to) return false;
      return true;
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((b) => buildBlockoutDto(store, b));
}

export function createDemoBlockout(
  actor: RbacActor,
  input: CreateBlockoutRequest,
): BlockoutDate {
  const store = getInternalDemoStore();
  const created: DemoBlockoutRecord = {
    id: crypto.randomUUID(),
    profileId: actor.id,
    startDate: input.startDate,
    endDate: input.endDate,
    reason: input.reason ?? null,
    createdAt: new Date().toISOString(),
  };
  store.blockouts.push(created);
  return buildBlockoutDto(store, created);
}

export function deleteDemoBlockout(
  blockoutId: string,
  actor: RbacActor,
): { deleted: true; id: string } {
  const store = getInternalDemoStore();
  const idx = store.blockouts.findIndex((b) => b.id === blockoutId);
  if (idx === -1) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Blockout date not found.');
  }
  const blockout = store.blockouts[idx];
  if (!blockout || !can(actor, 'blockout:delete', { ownerId: blockout.profileId })) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'You can only delete your own blockout dates.',
    );
  }
  store.blockouts.splice(idx, 1);
  return { deleted: true, id: blockoutId };
}
