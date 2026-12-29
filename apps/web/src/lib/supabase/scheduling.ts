import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@paw/db';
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
import { toIsoTimestamp } from './mappers';

type DbClient = SupabaseClient<Database>;
type ServiceRow = Database['public']['Tables']['services']['Row'];
type AssignmentRow = Database['public']['Tables']['service_assignments']['Row'];
type PositionRow = Database['public']['Tables']['positions']['Row'];
type TeamRow = Database['public']['Tables']['teams']['Row'];
type BlockoutRow = Database['public']['Tables']['blockout_dates']['Row'];

interface ProfileSummary {
  id: string;
  full_name: string;
  email: string;
  status: Database['public']['Enums']['account_status'];
}

interface SchedulingIndexes {
  positionsById: Map<string, PositionRow>;
  teamsById: Map<string, TeamRow>;
  profilesById: Map<string, ProfileSummary>;
  assignmentsByServiceId: Map<string, AssignmentRow[]>;
  blockoutsByProfileId: Map<string, Array<{ id: string; profileId: string; startDate: string; endDate: string; reason: string | null }>>;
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
      'CONFLICT_DUPLICATE',
      'A matching record already exists.',
    );
  }
  if (error.code === 'PGRST116') {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Requested record was not found.');
  }
  throw new ApiHttpError(500, 'INTERNAL_ERROR', `${fallback}: ${error.message}`);
}

export function normalizeClockTime(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  const match = /^(\d{2}:\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match || !match[1]) return trimmed;
  return match[2] && match[2] !== '00' ? `${match[1]}:${match[2]}` : match[1];
}

function buildAssignmentDto(
  indexes: SchedulingIndexes,
  service: ServiceRow,
  record: AssignmentRow,
  existingServiceAssignments: Array<{
    id: string;
    profileId: string;
    status: AssignmentRow['status'];
    positionLabel: string;
  }>,
  viewer: { actorId: string; canViewAllBlockouts: boolean },
): ServiceAssignment | null {
  const pos = indexes.positionsById.get(record.position_id);
  if (!pos) return null;
  const team = indexes.teamsById.get(pos.team_id);
  if (!team) return null;
  const member = indexes.profilesById.get(record.profile_id);
  if (!member) return null;

  const canSeePrivateDetails =
    viewer.canViewAllBlockouts || record.profile_id === viewer.actorId;
  const conflictReport =
    canSeePrivateDetails && record.status !== 'declined'
      ? checkAssignmentConflicts({
          serviceDate: service.service_date,
          profileId: record.profile_id,
          ignoreAssignmentId: record.id,
          existingServiceAssignments,
          memberBlockouts:
            indexes.blockoutsByProfileId.get(record.profile_id) ?? [],
        })
      : { warnings: [] };

  return {
    id: record.id,
    serviceId: record.service_id,
    positionId: record.position_id,
    teamId: team.id,
    teamSlug: team.slug,
    teamName: team.name,
    category: pos.category,
    positionName: pos.name,
    profileId: record.profile_id,
    memberName: member.full_name,
    memberEmail: member.email,
    status: record.status,
    notes: record.notes,
    declineReason: canSeePrivateDetails ? record.decline_reason : null,
    conflictOverride: record.conflict_override,
    respondedAt: record.responded_at ? toIsoTimestamp(record.responded_at) : null,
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

function buildServiceSummaryIndexed(
  indexes: SchedulingIndexes,
  service: ServiceRow,
  actor: RbacActor,
): { summary: ServiceSummary; assignments: ServiceAssignment[] } {
  const serviceRecords = indexes.assignmentsByServiceId.get(service.id) ?? [];
  const existingServiceAssignments = serviceRecords.map((a) => {
    const p = indexes.positionsById.get(a.position_id);
    return {
      id: a.id,
      profileId: a.profile_id,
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
      serviceType: service.service_type,
      serviceDate: service.service_date,
      startTime: normalizeClockTime(service.start_time) ?? service.start_time,
      endTime: normalizeClockTime(service.end_time),
      location: service.location,
      rehearsalAt: service.rehearsal_at
        ? toIsoTimestamp(service.rehearsal_at)
        : null,
      rehearsalNotes: service.rehearsal_notes,
      themeNotes: service.theme_notes,
      status: service.status,
      templateId: service.template_id,
      publishedAt: service.published_at
        ? toIsoTimestamp(service.published_at)
        : null,
      createdAt: toIsoTimestamp(service.created_at),
      updatedAt: toIsoTimestamp(service.updated_at),
      assignmentCounts: buildCounts(assignments),
      myAssignments: assignments.filter((a) => a.profileId === actor.id),
    },
    assignments,
  };
}

async function loadSchedulingIndexes(
  supabase: DbClient,
  serviceIds: string[],
  actor: RbacActor,
): Promise<SchedulingIndexes> {
  let assignmentsPromise;
  if (serviceIds.length > 0) {
    assignmentsPromise = supabase
      .from('service_assignments')
      .select('*')
      .in('service_id', serviceIds);
  } else {
    assignmentsPromise = Promise.resolve({
      data: [] as AssignmentRow[],
      error: null,
    });
  }

  const blockoutsQuery = can(actor, 'blockout:view_all')
    ? supabase.from('blockout_dates').select('*')
    : supabase.from('blockout_dates').select('*').eq('profile_id', actor.id);

  const [positionsRes, teamsRes, profilesRes, assignmentsRes, blockoutsRes] =
    await Promise.all([
      supabase.from('positions').select('*'),
      supabase.from('teams').select('*'),
      supabase.from('profiles').select('id, full_name, email, status'),
      assignmentsPromise,
      blockoutsQuery,
    ]);

  if (positionsRes.error) mapDbError(positionsRes.error, 'Failed to load positions');
  if (teamsRes.error) mapDbError(teamsRes.error, 'Failed to load teams');
  if (profilesRes.error) mapDbError(profilesRes.error, 'Failed to load profiles');
  if (assignmentsRes.error) {
    mapDbError(assignmentsRes.error, 'Failed to load assignments');
  }
  if (blockoutsRes.error) mapDbError(blockoutsRes.error, 'Failed to load blockouts');

  const assignmentsByServiceId = new Map<string, AssignmentRow[]>();
  for (const asn of assignmentsRes.data ?? []) {
    const bucket = assignmentsByServiceId.get(asn.service_id);
    if (bucket) {
      bucket.push(asn);
    } else {
      assignmentsByServiceId.set(asn.service_id, [asn]);
    }
  }

  const blockoutsByProfileId = new Map<
    string,
    Array<{ id: string; profileId: string; startDate: string; endDate: string; reason: string | null }>
  >();
  for (const blk of blockoutsRes.data ?? []) {
    const mapped = {
      id: blk.id,
      profileId: blk.profile_id,
      startDate: blk.start_date,
      endDate: blk.end_date,
      reason: blk.reason,
    };
    const bucket = blockoutsByProfileId.get(blk.profile_id);
    if (bucket) {
      bucket.push(mapped);
    } else {
      blockoutsByProfileId.set(blk.profile_id, [mapped]);
    }
  }

  return {
    positionsById: new Map((positionsRes.data ?? []).map((p) => [p.id, p])),
    teamsById: new Map((teamsRes.data ?? []).map((t) => [t.id, t])),
    profilesById: new Map((profilesRes.data ?? []).map((p) => [p.id, p])),
    assignmentsByServiceId,
    blockoutsByProfileId,
  };
}

export async function assertCanPublishOrCancelSupabaseService(
  supabase: DbClient,
  actor: RbacActor,
  serviceId: string | null,
  nextStatus: ServiceStatus,
): Promise<void> {
  if (actor.role === 'ministry_admin') {
    return;
  }

  let existingStatus: ServiceStatus | undefined;
  if (serviceId) {
    const { data: existing, error } = await supabase
      .from('services')
      .select('id, status')
      .eq('id', serviceId)
      .maybeSingle();
    if (error) mapDbError(error, 'Failed to load service');
    if (!existing) {
      throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
    }
    existingStatus = existing.status;
  }

  if (
    existingStatus &&
    (existingStatus === 'cancelled' || existingStatus === 'completed') &&
    nextStatus !== existingStatus
  ) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      `Only Ministry Admins can reopen or change a ${existingStatus} service.`,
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
      (nextStatus === 'draft' && existingStatus === 'published'));

  if (requiresExclusiveTeamScope && serviceId) {
    const [assignmentsRes, positionsRes] = await Promise.all([
      supabase
        .from('service_assignments')
        .select('position_id, status')
        .eq('service_id', serviceId)
        .neq('status', 'declined'),
      supabase.from('positions').select('id, team_id'),
    ]);
    if (assignmentsRes.error) {
      mapDbError(assignmentsRes.error, 'Failed to check service assignments');
    }
    if (positionsRes.error) {
      mapDbError(positionsRes.error, 'Failed to load positions');
    }
    const posTeamById = new Map(
      (positionsRes.data ?? []).map((p) => [p.id, p.team_id]),
    );
    const hasOtherTeamAssignments = (assignmentsRes.data ?? []).some((a) => {
      const teamId = posTeamById.get(a.position_id);
      return teamId ? !actor.ledTeamIds.includes(teamId) : false;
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

export async function listSupabaseServices(
  supabase: DbClient,
  actor: RbacActor,
  query: ServicesQuery,
): Promise<ServiceSummary[]> {
  const canSeeDrafts = can(actor, 'service:edit');
  let servicesQuery = supabase
    .from('services')
    .select('*')
    .order('service_date', { ascending: true })
    .order('start_time', { ascending: true });

  if (!canSeeDrafts) {
    servicesQuery = servicesQuery.in('status', ['published', 'completed']);
  }
  if (query.status) {
    servicesQuery = servicesQuery.eq('status', query.status);
  }
  if (query.from) {
    servicesQuery = servicesQuery.gte('service_date', query.from);
  }
  if (query.to) {
    servicesQuery = servicesQuery.lte('service_date', query.to);
  }

  const { data: services, error } = await servicesQuery;
  if (error) mapDbError(error, 'Failed to load services');

  const rows = services ?? [];
  const indexes = await loadSchedulingIndexes(
    supabase,
    rows.map((s) => s.id),
    actor,
  );
  return rows.map(
    (svc) => buildServiceSummaryIndexed(indexes, svc, actor).summary,
  );
}

export async function getSupabaseServiceDetail(
  supabase: DbClient,
  serviceId: string,
  actor: RbacActor,
): Promise<ServiceDetail> {
  const { data: service, error } = await supabase
    .from('services')
    .select('*')
    .eq('id', serviceId)
    .maybeSingle();

  if (error) mapDbError(error, 'Failed to load service');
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

  const indexes = await loadSchedulingIndexes(supabase, [service.id], actor);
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

export async function createSupabaseService(
  supabase: DbClient,
  actor: RbacActor,
  input: CreateServiceRequest,
): Promise<ServiceSummary> {
  if (input.templateId) {
    const { data: template, error: tplError } = await supabase
      .from('service_templates')
      .select('id')
      .eq('id', input.templateId)
      .maybeSingle();
    if (tplError) mapDbError(tplError, 'Failed to verify service template');
    if (!template) {
      throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
    }
  }

  const now = new Date().toISOString();
  const { data: created, error } = await supabase
    .from('services')
    .insert({
      title: input.title,
      service_type: input.serviceType,
      service_date: input.serviceDate,
      start_time: input.startTime,
      end_time: input.endTime ?? null,
      location: input.location,
      rehearsal_at: input.rehearsalAt ?? null,
      rehearsal_notes: input.rehearsalNotes ?? null,
      theme_notes: input.themeNotes ?? null,
      status: input.status,
      template_id: input.templateId ?? null,
      published_at: input.status === 'published' ? now : null,
      created_by: actor.id,
    })
    .select('*')
    .single();

  if (error) mapDbError(error, 'Failed to create service');

  if (input.templateId) {
    const { error: rpcError } = await supabase.rpc('apply_template_to_service', {
      p_service_id: created.id,
      p_template_id: input.templateId,
      p_mode: 'replace',
    });
    if (rpcError) {
      mapDbError(rpcError, 'Failed to apply service template');
    }
  }

  const indexes = await loadSchedulingIndexes(supabase, [created.id], actor);
  return buildServiceSummaryIndexed(indexes, created, actor).summary;
}

export async function updateSupabaseService(
  supabase: DbClient,
  serviceId: string,
  actor: RbacActor,
  input: UpdateServiceRequest,
): Promise<ServiceSummary> {
  const { data: current, error: fetchError } = await supabase
    .from('services')
    .select('*')
    .eq('id', serviceId)
    .maybeSingle();

  if (fetchError) mapDbError(fetchError, 'Failed to load service');
  if (!current) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }

  const nextStart =
    input.startTime ?? normalizeClockTime(current.start_time) ?? current.start_time;
  const nextEnd =
    input.endTime !== undefined
      ? input.endTime
      : normalizeClockTime(current.end_time);
  if (nextEnd && nextEnd <= nextStart) {
    throw new ApiHttpError(
      400,
      'VALIDATION_ERROR',
      'End time must be later than start time.',
    );
  }

  const updatePayload: Database['public']['Tables']['services']['Update'] = {
    start_time: nextStart,
    end_time: nextEnd,
  };
  if (input.title !== undefined) updatePayload.title = input.title;
  if (input.serviceType !== undefined) {
    updatePayload.service_type = input.serviceType;
  }
  if (input.serviceDate !== undefined) {
    updatePayload.service_date = input.serviceDate;
  }
  if (input.location !== undefined) updatePayload.location = input.location;
  if (input.rehearsalAt !== undefined) {
    updatePayload.rehearsal_at = input.rehearsalAt;
  }
  if (input.rehearsalNotes !== undefined) {
    updatePayload.rehearsal_notes = input.rehearsalNotes;
  }
  if (input.themeNotes !== undefined) {
    updatePayload.theme_notes = input.themeNotes;
  }
  if (input.status !== undefined) {
    updatePayload.status = input.status;
    if (input.status === 'published' && !current.published_at) {
      updatePayload.published_at = new Date().toISOString();
    }
  }

  const { data: updated, error } = await supabase
    .from('services')
    .update(updatePayload)
    .eq('id', serviceId)
    .select('*')
    .single();

  if (error) mapDbError(error, 'Failed to update service');

  const indexes = await loadSchedulingIndexes(supabase, [updated.id], actor);
  return buildServiceSummaryIndexed(indexes, updated, actor).summary;
}

export async function deleteSupabaseService(
  supabase: DbClient,
  serviceId: string,
): Promise<{ deleted: true; id: string }> {
  const { data, error } = await supabase
    .from('services')
    .delete()
    .eq('id', serviceId)
    .select('id')
    .maybeSingle();

  if (error) mapDbError(error, 'Failed to delete service');
  if (!data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }

  return { deleted: true, id: data.id };
}

export async function checkSupabaseServiceConflicts(
  supabase: DbClient,
  serviceId: string,
  profileId: string,
  actor?: RbacActor,
  positionId?: string,
  ignoreAssignmentId?: string,
): Promise<ConflictsCheckData> {
  const [serviceRes, positionRes, memberRes, assignmentsRes, positionsRes, blockoutsRes] =
    await Promise.all([
      supabase.from('services').select('id, service_date').eq('id', serviceId).maybeSingle(),
      positionId
        ? supabase.from('positions').select('id, team_id').eq('id', positionId).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase.from('profiles').select('id').eq('id', profileId).maybeSingle(),
      supabase
        .from('service_assignments')
        .select('id, profile_id, position_id, status')
        .eq('service_id', serviceId),
      supabase.from('positions').select('id, category, name'),
      supabase
        .from('blockout_dates')
        .select('id, profile_id, start_date, end_date, reason')
        .eq('profile_id', profileId),
    ]);

  if (serviceRes.error) mapDbError(serviceRes.error, 'Failed to load service');
  if (!serviceRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }

  if (positionId) {
    if (positionRes.error) mapDbError(positionRes.error, 'Failed to load position');
    if (!positionRes.data) {
      throw new ApiHttpError(404, 'NOT_FOUND', 'Position not found.');
    }
    if (actor && !can(actor, 'assignment:manage', { teamId: positionRes.data.team_id })) {
      throw new ApiHttpError(
        403,
        getPermissionDenialCode(actor, 'assignment:manage', {
          teamId: positionRes.data.team_id,
        }),
        'You can only check position conflicts for your own team.',
      );
    }
  }

  if (memberRes.error) mapDbError(memberRes.error, 'Failed to load member');
  if (!memberRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Member not found.');
  }
  if (assignmentsRes.error) {
    mapDbError(assignmentsRes.error, 'Failed to load service assignments');
  }
  if (positionsRes.error) mapDbError(positionsRes.error, 'Failed to load positions');
  if (blockoutsRes.error) mapDbError(blockoutsRes.error, 'Failed to load blockouts');

  const posById = new Map((positionsRes.data ?? []).map((p) => [p.id, p]));
  const existingServiceAssignments = (assignmentsRes.data ?? []).map((a) => {
    const p = posById.get(a.position_id);
    return {
      id: a.id,
      profileId: a.profile_id,
      status: a.status,
      positionLabel: p ? `${p.category}: ${p.name}` : 'Unknown Position',
    };
  });

  const memberBlockouts = (blockoutsRes.data ?? []).map((b) => ({
    id: b.id,
    profileId: b.profile_id,
    startDate: b.start_date,
    endDate: b.end_date,
    reason: b.reason,
  }));

  return checkAssignmentConflicts({
    serviceDate: serviceRes.data.service_date,
    profileId,
    ignoreAssignmentId,
    existingServiceAssignments,
    memberBlockouts,
  });
}

export async function createSupabaseAssignment(
  supabase: DbClient,
  serviceId: string,
  actor: RbacActor,
  input: CreateAssignmentRequest,
): Promise<ServiceAssignment> {
  const [serviceRes, positionRes, memberRes, existingDupRes] = await Promise.all([
    supabase.from('services').select('*').eq('id', serviceId).maybeSingle(),
    supabase.from('positions').select('*').eq('id', input.positionId).maybeSingle(),
    supabase
      .from('profiles')
      .select('id, full_name, email, status')
      .eq('id', input.profileId)
      .maybeSingle(),
    supabase
      .from('service_assignments')
      .select('id')
      .eq('service_id', serviceId)
      .eq('position_id', input.positionId)
      .eq('profile_id', input.profileId)
      .maybeSingle(),
  ]);

  if (serviceRes.error) mapDbError(serviceRes.error, 'Failed to load service');
  if (!serviceRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  if (positionRes.error) mapDbError(positionRes.error, 'Failed to load position');
  if (!positionRes.data || !positionRes.data.is_active) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Active position not found.');
  }
  if (memberRes.error) mapDbError(memberRes.error, 'Failed to load volunteer');
  if (!memberRes.data || memberRes.data.status !== 'active') {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Active volunteer not found.');
  }

  if (!can(actor, 'assignment:manage', { teamId: positionRes.data.team_id })) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'assignment:manage', {
        teamId: positionRes.data.team_id,
      }),
      'You can only manage roster assignments for your own team.',
    );
  }

  if (existingDupRes.error) {
    mapDbError(existingDupRes.error, 'Failed to check existing assignment');
  }
  if (existingDupRes.data) {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      `${memberRes.data.full_name} is already assigned to ${positionRes.data.name} for this service.`,
    );
  }

  const conflictReport = await checkSupabaseServiceConflicts(
    supabase,
    serviceId,
    input.profileId,
  );
  if (conflictReport.hasConflicts && !input.allowConflictOverride) {
    const primaryCode =
      conflictReport.blockouts.length > 0
        ? 'CONFLICT_BLOCKOUT_DATE'
        : 'CONFLICT_DOUBLE_BOOKED';
    throw new ApiHttpError(
      409,
      primaryCode,
      primaryCode === 'CONFLICT_BLOCKOUT_DATE'
        ? `${memberRes.data.full_name} has a blockout date covering ${serviceRes.data.service_date}.`
        : `${memberRes.data.full_name} is already scheduled on another role in this service.`,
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

  const { data: created, error } = await supabase
    .from('service_assignments')
    .insert({
      service_id: serviceId,
      position_id: input.positionId,
      profile_id: input.profileId,
      status: 'pending',
      notes: input.notes ?? null,
      conflict_override: conflictReport.hasConflicts,
      assigned_by: actor.id,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new ApiHttpError(
        409,
        'CONFLICT_DUPLICATE',
        `${memberRes.data.full_name} is already assigned to ${positionRes.data.name} for this service.`,
      );
    }
    mapDbError(error, 'Failed to create assignment');
  }

  const indexes = await loadSchedulingIndexes(supabase, [serviceId], actor);
  const existingServiceAssignments = (
    indexes.assignmentsByServiceId.get(serviceId) ?? []
  ).map((a) => {
    const p = indexes.positionsById.get(a.position_id);
    return {
      id: a.id,
      profileId: a.profile_id,
      status: a.status,
      positionLabel: p ? `${p.category}: ${p.name}` : 'Unknown Position',
    };
  });
  const dto = buildAssignmentDto(
    indexes,
    serviceRes.data,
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

export async function deleteSupabaseAssignment(
  supabase: DbClient,
  assignmentId: string,
  actor: RbacActor,
): Promise<{ deleted: true; id: string }> {
  const { data: assignment, error: fetchError } = await supabase
    .from('service_assignments')
    .select('id, position_id')
    .eq('id', assignmentId)
    .maybeSingle();

  if (fetchError) mapDbError(fetchError, 'Failed to load assignment');
  if (!assignment) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Assignment not found.');
  }

  const { data: position, error: posError } = await supabase
    .from('positions')
    .select('team_id')
    .eq('id', assignment.position_id)
    .maybeSingle();
  if (posError) mapDbError(posError, 'Failed to load position');
  if (!position) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Position not found.');
  }

  if (!can(actor, 'assignment:manage', { teamId: position.team_id })) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'assignment:manage', {
        teamId: position.team_id,
      }),
      'You can only remove roster assignments for your own team.',
    );
  }

  const { error: deleteError } = await supabase
    .from('service_assignments')
    .delete()
    .eq('id', assignmentId);
  if (deleteError) mapDbError(deleteError, 'Failed to delete assignment');

  return { deleted: true, id: assignmentId };
}

export async function respondSupabaseAssignment(
  supabase: DbClient,
  assignmentId: string,
  actor: RbacActor,
  input: RespondAssignmentRequest,
): Promise<ServiceAssignment> {
  const { data: assignment, error: fetchError } = await supabase
    .from('service_assignments')
    .select('*')
    .eq('id', assignmentId)
    .maybeSingle();

  if (fetchError) mapDbError(fetchError, 'Failed to load assignment');
  if (!assignment) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Assignment not found.');
  }
  if (!can(actor, 'assignment:respond', { ownerId: assignment.profile_id })) {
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
  const { data: updated, error: updateError } = await supabase
    .from('service_assignments')
    .update({
      status: input.status,
      decline_reason:
        input.status === 'declined' ? (input.declineReason ?? null) : null,
      responded_at: now,
    })
    .eq('id', assignmentId)
    .select('*')
    .single();

  if (updateError) mapDbError(updateError, 'Failed to update assignment response');

  const { data: service, error: serviceError } = await supabase
    .from('services')
    .select('*')
    .eq('id', updated.service_id)
    .single();
  if (serviceError) mapDbError(serviceError, 'Failed to load service');

  const indexes = await loadSchedulingIndexes(supabase, [service.id], actor);
  const existingServiceAssignments = (
    indexes.assignmentsByServiceId.get(service.id) ?? []
  ).map((a) => {
    const p = indexes.positionsById.get(a.position_id);
    return {
      id: a.id,
      profileId: a.profile_id,
      status: a.status,
      positionLabel: p ? `${p.category}: ${p.name}` : 'Unknown Position',
    };
  });
  const dto = buildAssignmentDto(
    indexes,
    service,
    updated,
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
  row: BlockoutRow,
  memberNames: Map<string, string>,
): BlockoutDate {
  return {
    id: row.id,
    profileId: row.profile_id,
    memberName: memberNames.get(row.profile_id) ?? 'Unknown Volunteer',
    startDate: row.start_date,
    endDate: row.end_date,
    reason: row.reason,
    createdAt: toIsoTimestamp(row.created_at),
  };
}

export async function listSupabaseBlockouts(
  supabase: DbClient,
  actor: RbacActor,
  query: BlockoutsQuery,
): Promise<BlockoutDate[]> {
  const canViewAll = can(actor, 'blockout:view_all');
  if (!canViewAll && query.profileId && query.profileId !== actor.id) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'Members can only view their own blockout dates.',
    );
  }

  let dbQuery = supabase
    .from('blockout_dates')
    .select('*')
    .order('start_date', { ascending: true });

  if (!canViewAll) {
    dbQuery = dbQuery.eq('profile_id', actor.id);
  } else if (query.profileId) {
    dbQuery = dbQuery.eq('profile_id', query.profileId);
  }
  if (query.from) {
    dbQuery = dbQuery.gte('end_date', query.from);
  }
  if (query.to) {
    dbQuery = dbQuery.lte('start_date', query.to);
  }

  const [blockoutsRes, profilesRes] = await Promise.all([
    dbQuery,
    supabase.from('profiles').select('id, full_name'),
  ]);
  if (blockoutsRes.error) {
    mapDbError(blockoutsRes.error, 'Failed to load blockout dates');
  }
  if (profilesRes.error) mapDbError(profilesRes.error, 'Failed to load profiles');

  const memberNames = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name]),
  );
  return (blockoutsRes.data ?? []).map((row) =>
    buildBlockoutDto(row, memberNames),
  );
}

export async function createSupabaseBlockout(
  supabase: DbClient,
  actor: RbacActor,
  input: CreateBlockoutRequest,
): Promise<BlockoutDate> {
  const [insertRes, profileRes] = await Promise.all([
    supabase
      .from('blockout_dates')
      .insert({
        profile_id: actor.id,
        start_date: input.startDate,
        end_date: input.endDate,
        reason: input.reason ?? null,
      })
      .select('*')
      .single(),
    supabase
      .from('profiles')
      .select('full_name')
      .eq('id', actor.id)
      .maybeSingle(),
  ]);

  if (insertRes.error) {
    mapDbError(insertRes.error, 'Failed to create blockout date');
  }
  const memberNames = new Map<string, string>();
  if (profileRes.data) {
    memberNames.set(actor.id, profileRes.data.full_name);
  }
  return buildBlockoutDto(insertRes.data, memberNames);
}

export async function deleteSupabaseBlockout(
  supabase: DbClient,
  blockoutId: string,
  actor: RbacActor,
): Promise<{ deleted: true; id: string }> {
  const { data: blockout, error: fetchError } = await supabase
    .from('blockout_dates')
    .select('id, profile_id')
    .eq('id', blockoutId)
    .maybeSingle();

  if (fetchError) mapDbError(fetchError, 'Failed to load blockout date');
  if (!blockout) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Blockout date not found.');
  }
  if (!can(actor, 'blockout:delete', { ownerId: blockout.profile_id })) {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_ROLE',
      'You can only delete your own blockout dates.',
    );
  }

  const { error: deleteError } = await supabase
    .from('blockout_dates')
    .delete()
    .eq('id', blockoutId);
  if (deleteError) mapDbError(deleteError, 'Failed to delete blockout date');

  return { deleted: true, id: blockoutId };
}
