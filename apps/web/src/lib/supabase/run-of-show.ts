import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@paw/db';
import {
  can,
  computeTimelineTimestamps,
  getPermissionDenialCode,
  type ApplyTemplateRequest,
  type CreateRunOfShowItemRequest,
  type CreateTemplateRequest,
  type DuplicateTemplateRequest,
  type RbacActor,
  type RunOfShowData,
  type RunOfShowItem,
  type ServiceTemplate,
  type UpdateRunOfShowItemRequest,
  type UpdateTemplateRequest,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import { toIsoTimestamp } from './mappers';
import { getSupabaseServiceDetail, normalizeClockTime } from './scheduling';

type DbClient = SupabaseClient<Database>;
type RosRow = Database['public']['Tables']['run_of_show_items']['Row'];
type TemplateRow = Database['public']['Tables']['service_templates']['Row'];
type TemplateItemRow =
  Database['public']['Tables']['service_template_items']['Row'];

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
  if (error.code === 'PGRST116' || error.code === 'P0002') {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Requested record was not found.');
  }
  if (error.code === '22023') {
    throw new ApiHttpError(400, 'VALIDATION_ERROR', error.message);
  }
  throw new ApiHttpError(500, 'INTERNAL_ERROR', `${fallback}: ${error.message}`);
}

const CUE_FIELD_CHECKS = [
  {
    field: 'cueMusic',
    dbColumn: 'cue_music',
    action: 'run_of_show:cue_music',
    label: 'Music cues',
  },
  {
    field: 'cueTech',
    dbColumn: 'cue_tech',
    action: 'run_of_show:cue_tech',
    label: 'Tech cues',
  },
  {
    field: 'cuePresentor',
    dbColumn: 'cue_presentor',
    action: 'run_of_show:cue_presentor',
    label: 'Presentor cues',
  },
  {
    field: 'cueUsher',
    dbColumn: 'cue_usher',
    action: 'run_of_show:cue_usher',
    label: 'Usher cues',
  },
] as const;

function assertCuePermissions(
  actor: RbacActor,
  input: {
    cueMusic?: string | null;
    cueTech?: string | null;
    cuePresentor?: string | null;
    cueUsher?: string | null;
  },
) {
  for (const check of CUE_FIELD_CHECKS) {
    if (input[check.field] !== undefined && !can(actor, check.action)) {
      throw new ApiHttpError(
        403,
        getPermissionDenialCode(actor, check.action),
        `You do not have permission to edit ${check.label}.`,
      );
    }
  }
}

function hasNonEmptyCue(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function assertTemplateCreateCuePermissions(
  actor: RbacActor,
  items: CreateTemplateRequest['items'],
) {
  for (const item of items) {
    const checkInput: {
      cueMusic?: string | null;
      cueTech?: string | null;
      cuePresentor?: string | null;
      cueUsher?: string | null;
    } = {};
    if (hasNonEmptyCue(item.cueMusic)) checkInput.cueMusic = item.cueMusic;
    if (hasNonEmptyCue(item.cueTech)) checkInput.cueTech = item.cueTech;
    if (hasNonEmptyCue(item.cuePresentor)) {
      checkInput.cuePresentor = item.cuePresentor;
    }
    if (hasNonEmptyCue(item.cueUsher)) checkInput.cueUsher = item.cueUsher;
    assertCuePermissions(actor, checkInput);
  }
}

async function buildRunOfShowData(
  supabase: DbClient,
  serviceId: string,
  startTime: string,
): Promise<RunOfShowData> {
  const { data: itemsData, error: itemsError } = await supabase
    .from('run_of_show_items')
    .select('*')
    .eq('service_id', serviceId)
    .order('sort_order', { ascending: true });

  if (itemsError) {
    mapDbError(itemsError, 'Failed to load run-of-show items');
  }

  const records = itemsData ?? [];
  const songIds = Array.from(
    new Set(records.map((r) => r.song_id).filter((id): id is string => Boolean(id))),
  );
  const songsById = new Map<string, { title: string; default_key: string }>();
  if (songIds.length > 0) {
    const { data: songsData, error: songsError } = await supabase
      .from('songs')
      .select('id, title, default_key')
      .in('id', songIds);
    if (songsError) mapDbError(songsError, 'Failed to load linked songs');
    for (const song of songsData ?? []) {
      songsById.set(song.id, {
        title: song.title,
        default_key: song.default_key,
      });
    }
  }

  const normalizedStart = normalizeClockTime(startTime) ?? startTime;
  const timeline = computeTimelineTimestamps(
    normalizedStart,
    records.map((r) => ({
      durationSeconds: r.duration_seconds,
      itemType: r.item_type,
    })),
  );

  const items: RunOfShowItem[] = records.map((r: RosRow, idx: number) => {
    const song = r.song_id ? songsById.get(r.song_id) : undefined;
    const effectiveKey = r.song_key_override ?? song?.default_key ?? null;
    return {
      id: r.id,
      serviceId: r.service_id,
      sortOrder: idx + 1,
      itemType: r.item_type,
      title: r.title,
      durationSeconds: r.duration_seconds,
      startTimestamp: timeline.itemStartTimes[idx] ?? normalizedStart,
      songId: r.song_id,
      songTitle: song?.title ?? null,
      songDefaultKey: song?.default_key ?? null,
      songKeyOverride: r.song_key_override,
      effectiveKey,
      assigneeLabel: r.assignee_label,
      cueMusic: r.cue_music,
      cueTech: r.cue_tech,
      cuePresentor: r.cue_presentor,
      cueUsher: r.cue_usher,
    };
  });

  return {
    serviceId,
    startTime: normalizedStart,
    estimatedEndTime: timeline.estimatedEndTime,
    totalDurationSeconds: timeline.totalDurationSeconds,
    items,
  };
}

export async function getSupabaseRunOfShow(
  supabase: DbClient,
  serviceId: string,
  actor: RbacActor,
): Promise<RunOfShowData> {
  const detail = await getSupabaseServiceDetail(supabase, serviceId, actor);
  return buildRunOfShowData(supabase, serviceId, detail.service.startTime);
}

export async function createSupabaseRunOfShowItem(
  supabase: DbClient,
  serviceId: string,
  actor: RbacActor,
  input: CreateRunOfShowItemRequest,
): Promise<RunOfShowItem> {
  if (!can(actor, 'run_of_show:structure_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'run_of_show:structure_edit'),
      'Only Team Leads and Ministry Admins can add run-of-show items.',
    );
  }
  assertCuePermissions(actor, input);

  const [serviceRes, existingRes, songRes] = await Promise.all([
    supabase.from('services').select('id, start_time').eq('id', serviceId).maybeSingle(),
    supabase
      .from('run_of_show_items')
      .select('id, sort_order')
      .eq('service_id', serviceId)
      .order('sort_order', { ascending: true }),
    input.songId
      ? supabase.from('songs').select('id').eq('id', input.songId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (serviceRes.error) mapDbError(serviceRes.error, 'Failed to load service');
  if (!serviceRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  if (existingRes.error) {
    mapDbError(existingRes.error, 'Failed to load existing run-of-show items');
  }
  if (input.songId) {
    if (songRes.error) mapDbError(songRes.error, 'Failed to verify linked song');
    if (!songRes.data) {
      throw new ApiHttpError(404, 'NOT_FOUND', 'Linked song not found.');
    }
  }

  const existing = existingRes.data ?? [];
  const nextOrder =
    existing.reduce((max, i) => (i.sort_order > max ? i.sort_order : max), 0) + 1;

  const insertPayload: Database['public']['Tables']['run_of_show_items']['Insert'] = {
    service_id: serviceId,
    sort_order: nextOrder,
    item_type: input.itemType,
    title: input.title,
    duration_seconds: input.durationSeconds,
    song_id: input.songId ?? null,
    song_key_override: input.songKeyOverride ?? null,
    assignee_label: input.assigneeLabel ?? null,
    cue_music: input.cueMusic ?? null,
    cue_tech: input.cueTech ?? null,
    cue_presentor: input.cuePresentor ?? null,
    cue_usher: input.cueUsher ?? null,
  };

  const { data: created, error } = await supabase
    .from('run_of_show_items')
    .insert(insertPayload)
    .select('id')
    .single();

  if (error) mapDbError(error, 'Failed to add run-of-show item');

  if (input.insertAt !== undefined && existing.length > 0) {
    const orderedIds = existing.map((i) => i.id);
    const targetIdx = Math.max(
      0,
      Math.min(orderedIds.length, input.insertAt - 1),
    );
    orderedIds.splice(targetIdx, 0, created.id);
    const { error: reorderError } = await supabase.rpc(
      'reorder_run_of_show_items',
      { p_service_id: serviceId, p_ordered_ids: orderedIds },
    );
    if (reorderError) {
      mapDbError(reorderError, 'Failed to place run-of-show item');
    }
  }

  const data = await buildRunOfShowData(
    supabase,
    serviceId,
    serviceRes.data.start_time,
  );
  const dto = data.items.find((i) => i.id === created.id);
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build item.');
  }
  return dto;
}

export async function updateSupabaseRunOfShowItem(
  supabase: DbClient,
  itemId: string,
  actor: RbacActor,
  input: UpdateRunOfShowItemRequest,
): Promise<RunOfShowItem> {
  const { data: item, error: fetchError } = await supabase
    .from('run_of_show_items')
    .select('id, service_id')
    .eq('id', itemId)
    .maybeSingle();

  if (fetchError) mapDbError(fetchError, 'Failed to load run-of-show item');
  if (!item) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Run-of-show item not found.');
  }

  const hasStructureChange =
    input.itemType !== undefined ||
    input.title !== undefined ||
    input.durationSeconds !== undefined ||
    input.songId !== undefined ||
    input.songKeyOverride !== undefined ||
    input.assigneeLabel !== undefined;

  if (hasStructureChange && !can(actor, 'run_of_show:structure_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'run_of_show:structure_edit'),
      'Only Team Leads and Ministry Admins can modify timeline structure.',
    );
  }
  assertCuePermissions(actor, input);

  if (input.songId) {
    const { data: song, error: songError } = await supabase
      .from('songs')
      .select('id')
      .eq('id', input.songId)
      .maybeSingle();
    if (songError) mapDbError(songError, 'Failed to verify linked song');
    if (!song) {
      throw new ApiHttpError(404, 'NOT_FOUND', 'Linked song not found.');
    }
  }

  const updatePayload: Database['public']['Tables']['run_of_show_items']['Update'] = {};
  if (input.itemType !== undefined) updatePayload.item_type = input.itemType;
  if (input.title !== undefined) updatePayload.title = input.title;
  if (input.durationSeconds !== undefined) {
    updatePayload.duration_seconds = input.durationSeconds;
  }
  if (input.songId !== undefined) updatePayload.song_id = input.songId;
  if (input.songKeyOverride !== undefined) {
    updatePayload.song_key_override = input.songKeyOverride;
  }
  if (input.assigneeLabel !== undefined) {
    updatePayload.assignee_label = input.assigneeLabel;
  }
  if (input.cueMusic !== undefined) updatePayload.cue_music = input.cueMusic;
  if (input.cueTech !== undefined) updatePayload.cue_tech = input.cueTech;
  if (input.cuePresentor !== undefined) {
    updatePayload.cue_presentor = input.cuePresentor;
  }
  if (input.cueUsher !== undefined) updatePayload.cue_usher = input.cueUsher;

  const { error: updateError } = await supabase
    .from('run_of_show_items')
    .update(updatePayload)
    .eq('id', itemId);
  if (updateError) mapDbError(updateError, 'Failed to update run-of-show item');

  const { data: service, error: serviceError } = await supabase
    .from('services')
    .select('id, start_time')
    .eq('id', item.service_id)
    .single();
  if (serviceError) mapDbError(serviceError, 'Failed to load service');

  const data = await buildRunOfShowData(
    supabase,
    service.id,
    service.start_time,
  );
  const dto = data.items.find((i) => i.id === itemId);
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build item.');
  }
  return dto;
}

export async function deleteSupabaseRunOfShowItem(
  supabase: DbClient,
  itemId: string,
  actor: RbacActor,
): Promise<{ deleted: true; id: string }> {
  if (!can(actor, 'run_of_show:structure_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'run_of_show:structure_edit'),
      'Only Team Leads and Ministry Admins can delete run-of-show items.',
    );
  }

  const { data: removed, error } = await supabase
    .from('run_of_show_items')
    .delete()
    .eq('id', itemId)
    .select('id, service_id')
    .maybeSingle();

  if (error) mapDbError(error, 'Failed to delete run-of-show item');
  if (!removed) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Run-of-show item not found.');
  }

  const { data: remaining, error: remError } = await supabase
    .from('run_of_show_items')
    .select('id')
    .eq('service_id', removed.service_id)
    .order('sort_order', { ascending: true });

  if (remError) mapDbError(remError, 'Failed to load remaining timeline items');
  if ((remaining ?? []).length > 0) {
    const { error: reorderError } = await supabase.rpc(
      'reorder_run_of_show_items',
      {
        p_service_id: removed.service_id,
        p_ordered_ids: (remaining ?? []).map((r) => r.id),
      },
    );
    if (reorderError) {
      mapDbError(reorderError, 'Failed to compact run-of-show ordering');
    }
  }

  return { deleted: true, id: itemId };
}

export async function reorderSupabaseRunOfShow(
  supabase: DbClient,
  serviceId: string,
  actor: RbacActor,
  orderedItemIds: string[],
): Promise<RunOfShowData> {
  if (!can(actor, 'run_of_show:structure_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'run_of_show:structure_edit'),
      'Only Team Leads and Ministry Admins can reorder the timeline.',
    );
  }

  const [serviceRes, existingRes] = await Promise.all([
    supabase.from('services').select('id, start_time').eq('id', serviceId).maybeSingle(),
    supabase
      .from('run_of_show_items')
      .select('id')
      .eq('service_id', serviceId),
  ]);

  if (serviceRes.error) mapDbError(serviceRes.error, 'Failed to load service');
  if (!serviceRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  if (existingRes.error) {
    mapDbError(existingRes.error, 'Failed to load run-of-show items');
  }

  const existingSet = new Set((existingRes.data ?? []).map((i) => i.id));
  const incomingSet = new Set(orderedItemIds);
  if (
    orderedItemIds.length !== existingSet.size ||
    incomingSet.size !== existingSet.size ||
    !orderedItemIds.every((id) => existingSet.has(id))
  ) {
    throw new ApiHttpError(
      400,
      'VALIDATION_ERROR',
      'orderedItemIds must contain every item ID of the service exactly once.',
    );
  }

  const { error: rpcError } = await supabase.rpc('reorder_run_of_show_items', {
    p_service_id: serviceId,
    p_ordered_ids: orderedItemIds,
  });
  if (rpcError) mapDbError(rpcError, 'Failed to reorder run-of-show timeline');

  return buildRunOfShowData(supabase, serviceId, serviceRes.data.start_time);
}

export async function applySupabaseTemplateToService(
  supabase: DbClient,
  serviceId: string,
  actor: RbacActor,
  input: ApplyTemplateRequest,
): Promise<RunOfShowData> {
  if (!can(actor, 'run_of_show:structure_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'run_of_show:structure_edit'),
      'Only Team Leads and Ministry Admins can apply templates.',
    );
  }

  const [serviceRes, tplRes] = await Promise.all([
    supabase.from('services').select('id, start_time').eq('id', serviceId).maybeSingle(),
    supabase
      .from('service_templates')
      .select('id')
      .eq('id', input.templateId)
      .maybeSingle(),
  ]);

  if (serviceRes.error) mapDbError(serviceRes.error, 'Failed to load service');
  if (!serviceRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  if (tplRes.error) mapDbError(tplRes.error, 'Failed to load template');
  if (!tplRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }

  const { error: rpcError } = await supabase.rpc('apply_template_to_service', {
    p_service_id: serviceId,
    p_template_id: input.templateId,
    p_mode: input.mode,
  });
  if (rpcError) mapDbError(rpcError, 'Failed to apply template to service');

  return buildRunOfShowData(supabase, serviceId, serviceRes.data.start_time);
}

function buildTemplateDto(
  row: TemplateRow,
  items: TemplateItemRow[],
): ServiceTemplate {
  const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
  const totalDurationSeconds = sorted.reduce(
    (sum, item) => sum + item.duration_seconds,
    0,
  );
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    defaultStart: normalizeClockTime(row.default_start),
    totalDurationSeconds,
    items: sorted.map((item) => ({
      id: item.id,
      templateId: item.template_id,
      sortOrder: item.sort_order,
      itemType: item.item_type,
      title: item.title,
      durationSeconds: item.duration_seconds,
      assigneeLabel: item.assignee_label,
      cueMusic: item.cue_music,
      cueTech: item.cue_tech,
      cuePresentor: item.cue_presentor,
      cueUsher: item.cue_usher,
    })),
    createdAt: toIsoTimestamp(row.created_at),
    updatedAt: toIsoTimestamp(row.updated_at),
  };
}

export async function listSupabaseTemplates(
  supabase: DbClient,
): Promise<ServiceTemplate[]> {
  const [tplRes, itemsRes] = await Promise.all([
    supabase.from('service_templates').select('*').order('name', { ascending: true }),
    supabase
      .from('service_template_items')
      .select('*')
      .order('sort_order', { ascending: true }),
  ]);

  if (tplRes.error) mapDbError(tplRes.error, 'Failed to load templates');
  if (itemsRes.error) mapDbError(itemsRes.error, 'Failed to load template items');

  const itemsByTemplateId = new Map<string, TemplateItemRow[]>();
  for (const item of itemsRes.data ?? []) {
    const bucket = itemsByTemplateId.get(item.template_id);
    if (bucket) {
      bucket.push(item);
    } else {
      itemsByTemplateId.set(item.template_id, [item]);
    }
  }

  return (tplRes.data ?? []).map((tpl) =>
    buildTemplateDto(tpl, itemsByTemplateId.get(tpl.id) ?? []),
  );
}

export async function getSupabaseTemplate(
  supabase: DbClient,
  id: string,
): Promise<ServiceTemplate> {
  const [tplRes, itemsRes] = await Promise.all([
    supabase.from('service_templates').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('service_template_items')
      .select('*')
      .eq('template_id', id)
      .order('sort_order', { ascending: true }),
  ]);

  if (tplRes.error) mapDbError(tplRes.error, 'Failed to load template');
  if (!tplRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }
  if (itemsRes.error) mapDbError(itemsRes.error, 'Failed to load template items');

  return buildTemplateDto(tplRes.data, itemsRes.data ?? []);
}

export async function createSupabaseTemplate(
  supabase: DbClient,
  actor: RbacActor,
  input: CreateTemplateRequest,
): Promise<ServiceTemplate> {
  if (!can(actor, 'template:create_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'template:create_edit'),
      'Only Team Leads and Ministry Admins can create service templates.',
    );
  }
  assertTemplateCreateCuePermissions(actor, input.items);

  const { data: existingTemplates, error: checkError } = await supabase
    .from('service_templates')
    .select('id, name');
  if (checkError) mapDbError(checkError, 'Failed to check template name');
  if (
    (existingTemplates ?? []).some(
      (t) => t.name.toLowerCase() === input.name.toLowerCase(),
    )
  ) {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      `Template "${input.name}" already exists.`,
    );
  }

  const { data: created, error: insertError } = await supabase
    .from('service_templates')
    .insert({
      name: input.name,
      description: input.description ?? null,
      default_start: input.defaultStart ?? null,
      created_by: actor.id,
    })
    .select('*')
    .single();

  if (insertError) {
    if (insertError.code === '23505') {
      throw new ApiHttpError(
        409,
        'CONFLICT_DUPLICATE',
        `Template "${input.name}" already exists.`,
      );
    }
    mapDbError(insertError, 'Failed to create template');
  }

  if (input.items.length > 0) {
    const { error: itemsError } = await supabase
      .from('service_template_items')
      .insert(
        input.items.map((item, idx) => ({
          template_id: created.id,
          sort_order: idx + 1,
          item_type: item.itemType,
          title: item.title,
          duration_seconds: item.durationSeconds,
          assignee_label: item.assigneeLabel ?? null,
          cue_music: item.cueMusic ?? null,
          cue_tech: item.cueTech ?? null,
          cue_presentor: item.cuePresentor ?? null,
          cue_usher: item.cueUsher ?? null,
        })),
      );
    if (itemsError) {
      await supabase.from('service_templates').delete().eq('id', created.id);
      mapDbError(itemsError, 'Failed to create template items');
    }
  }

  return getSupabaseTemplate(supabase, created.id);
}

export async function updateSupabaseTemplate(
  supabase: DbClient,
  id: string,
  actor: RbacActor,
  input: UpdateTemplateRequest,
): Promise<ServiceTemplate> {
  if (!can(actor, 'template:create_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'template:create_edit'),
      'Only Team Leads and Ministry Admins can edit service templates.',
    );
  }

  const [tplRes, itemsRes, siblingsRes] = await Promise.all([
    supabase.from('service_templates').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('service_template_items')
      .select('*')
      .eq('template_id', id)
      .order('sort_order', { ascending: true }),
    supabase.from('service_templates').select('id, name').neq('id', id),
  ]);

  if (tplRes.error) mapDbError(tplRes.error, 'Failed to load template');
  if (!tplRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }
  if (itemsRes.error) mapDbError(itemsRes.error, 'Failed to load template items');
  if (siblingsRes.error) {
    mapDbError(siblingsRes.error, 'Failed to validate template name');
  }

  if (
    input.name &&
    (siblingsRes.data ?? []).some(
      (t) => t.name.toLowerCase() === input.name?.toLowerCase(),
    )
  ) {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      `Template "${input.name}" already exists.`,
    );
  }

  const existingItems = itemsRes.data ?? [];

  if (input.items !== undefined && actor.role !== 'ministry_admin') {
    for (const check of CUE_FIELD_CHECKS) {
      if (can(actor, check.action)) continue;

      const existingCounts = new Map<string, number>();
      const existingByStepCue = new Map<string, number>();
      for (const existing of existingItems) {
        const val = existing[check.dbColumn]?.trim() ?? '';
        if (!val) continue;
        existingCounts.set(val, (existingCounts.get(val) ?? 0) + 1);
        const stepKey = `${existing.item_type}:${existing.title.trim().toLowerCase()}`;
        const composite = `${stepKey}::${val}`;
        existingByStepCue.set(
          composite,
          (existingByStepCue.get(composite) ?? 0) + 1,
        );
      }

      const incomingCounts = new Map<string, number>();
      const incomingByStepCue = new Map<string, number>();
      const incomingStepCounts = new Map<string, number>();
      for (const incoming of input.items) {
        const stepKey = `${incoming.itemType}:${incoming.title.trim().toLowerCase()}`;
        incomingStepCounts.set(
          stepKey,
          (incomingStepCounts.get(stepKey) ?? 0) + 1,
        );
        const val = incoming[check.field]?.trim() ?? '';
        if (!val) continue;
        incomingCounts.set(val, (incomingCounts.get(val) ?? 0) + 1);
        const composite = `${stepKey}::${val}`;
        incomingByStepCue.set(
          composite,
          (incomingByStepCue.get(composite) ?? 0) + 1,
        );
      }

      for (const [val, count] of incomingCounts.entries()) {
        if (count > (existingCounts.get(val) ?? 0)) {
          throw new ApiHttpError(
            403,
            getPermissionDenialCode(actor, check.action),
            `You do not have permission to edit ${check.label}.`,
          );
        }
      }

      for (const [composite, prevCount] of existingByStepCue.entries()) {
        const sepIdx = composite.indexOf('::');
        const stepKey = composite.slice(0, sepIdx);
        const stillPresent = incomingStepCounts.get(stepKey) ?? 0;
        const preserved = incomingByStepCue.get(composite) ?? 0;
        if (stillPresent > 0 && preserved < Math.min(prevCount, stillPresent)) {
          throw new ApiHttpError(
            403,
            getPermissionDenialCode(actor, check.action),
            `You do not have permission to clear or modify ${check.label}.`,
          );
        }
      }
    }
  }

  const updatePayload: Database['public']['Tables']['service_templates']['Update'] = {};
  if (input.name !== undefined) updatePayload.name = input.name;
  if (input.description !== undefined) updatePayload.description = input.description;
  if (input.defaultStart !== undefined) {
    updatePayload.default_start = input.defaultStart;
  }

  if (Object.keys(updatePayload).length > 0) {
    const { error: updateError } = await supabase
      .from('service_templates')
      .update(updatePayload)
      .eq('id', id);
    if (updateError) mapDbError(updateError, 'Failed to update template');
  }

  if (input.items !== undefined) {
    if (actor.role === 'ministry_admin') {
      const { error: deleteError } = await supabase
        .from('service_template_items')
        .delete()
        .eq('template_id', id);
      if (deleteError) {
        mapDbError(deleteError, 'Failed to replace template items');
      }

      if (input.items.length > 0) {
        const { error: insertError } = await supabase
          .from('service_template_items')
          .insert(
            input.items.map((item, idx) => ({
              template_id: id,
              sort_order: idx + 1,
              item_type: item.itemType,
              title: item.title,
              duration_seconds: item.durationSeconds,
              assignee_label: item.assigneeLabel ?? null,
              cue_music: item.cueMusic ?? null,
              cue_tech: item.cueTech ?? null,
              cue_presentor: item.cuePresentor ?? null,
              cue_usher: item.cueUsher ?? null,
            })),
          );
        if (insertError) {
          mapDbError(insertError, 'Failed to save template items');
        }
      }
    } else {
      // Team Lead path: shift existing rows to negative temp sort orders and
      // update matched rows in-place touching ONLY editable cue columns so
      // trg_guard_template_items_cue_columns allows cross-team templates.
      for (let i = 0; i < existingItems.length; i += 1) {
        const row = existingItems[i];
        if (!row) continue;
        const { error } = await supabase
          .from('service_template_items')
          .update({ sort_order: -10000 - i })
          .eq('id', row.id);
        if (error) {
          mapDbError(error, 'Failed to prepare template item reorder');
        }
      }

      const uneditableChecks = CUE_FIELD_CHECKS.filter(
        (c) => !can(actor, c.action),
      );
      const unmatchedExisting = [...existingItems];
      const matchedExistingIds = new Set<string>();

      for (let idx = 0; idx < input.items.length; idx += 1) {
        const incoming = input.items[idx];
        if (!incoming) continue;
        const stepKey = `${incoming.itemType}:${incoming.title.trim().toLowerCase()}`;

        const matchIdx = unmatchedExisting.findIndex((existing) => {
          const exKey = `${existing.item_type}:${existing.title.trim().toLowerCase()}`;
          if (exKey !== stepKey) return false;
          return uneditableChecks.every(
            (c) =>
              (existing[c.dbColumn]?.trim() ?? '') ===
              (incoming[c.field]?.trim() ?? ''),
          );
        });

        if (matchIdx >= 0) {
          const [matched] = unmatchedExisting.splice(matchIdx, 1);
          if (!matched) continue;
          matchedExistingIds.add(matched.id);

          const itemPatch: Database['public']['Tables']['service_template_items']['Update'] =
            {
              sort_order: idx + 1,
              item_type: incoming.itemType,
              title: incoming.title,
              duration_seconds: incoming.durationSeconds,
              assignee_label: incoming.assigneeLabel ?? null,
            };
          for (const c of CUE_FIELD_CHECKS) {
            if (can(actor, c.action)) {
              itemPatch[c.dbColumn] = incoming[c.field] ?? null;
            }
          }
          const { error: patchError } = await supabase
            .from('service_template_items')
            .update(itemPatch)
            .eq('id', matched.id);
          if (patchError) {
            mapDbError(patchError, 'Failed to update template item');
          }
        } else {
          const newItem: Database['public']['Tables']['service_template_items']['Insert'] =
            {
              template_id: id,
              sort_order: idx + 1,
              item_type: incoming.itemType,
              title: incoming.title,
              duration_seconds: incoming.durationSeconds,
              assignee_label: incoming.assigneeLabel ?? null,
              cue_music: can(actor, 'run_of_show:cue_music')
                ? (incoming.cueMusic ?? null)
                : null,
              cue_tech: can(actor, 'run_of_show:cue_tech')
                ? (incoming.cueTech ?? null)
                : null,
              cue_presentor: can(actor, 'run_of_show:cue_presentor')
                ? (incoming.cuePresentor ?? null)
                : null,
              cue_usher: can(actor, 'run_of_show:cue_usher')
                ? (incoming.cueUsher ?? null)
                : null,
            };
          const { error: insertError } = await supabase
            .from('service_template_items')
            .insert(newItem);
          if (insertError) {
            mapDbError(insertError, 'Failed to insert template item');
          }
        }
      }

      const toDeleteIds = existingItems
        .filter((item) => !matchedExistingIds.has(item.id))
        .map((item) => item.id);
      if (toDeleteIds.length > 0) {
        const { error: deleteError } = await supabase
          .from('service_template_items')
          .delete()
          .in('id', toDeleteIds);
        if (deleteError) {
          mapDbError(deleteError, 'Failed to remove old template items');
        }
      }
    }
  }

  return getSupabaseTemplate(supabase, id);
}

export async function deleteSupabaseTemplate(
  supabase: DbClient,
  id: string,
  actor: RbacActor,
): Promise<{ deleted: true; id: string }> {
  if (!can(actor, 'template:delete')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'template:delete'),
      'Only Ministry Admins can delete service templates.',
    );
  }

  const { data, error } = await supabase
    .from('service_templates')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) mapDbError(error, 'Failed to delete template');
  if (!data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }

  return { deleted: true, id: data.id };
}

export async function duplicateSupabaseTemplate(
  supabase: DbClient,
  id: string,
  actor: RbacActor,
  input: DuplicateTemplateRequest = {},
): Promise<ServiceTemplate> {
  if (!can(actor, 'template:create_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'template:create_edit'),
      'Only Team Leads and Ministry Admins can duplicate service templates.',
    );
  }

  const [sourceRes, allNamesRes] = await Promise.all([
    supabase.from('service_templates').select('id').eq('id', id).maybeSingle(),
    input.name
      ? supabase.from('service_templates').select('name')
      : Promise.resolve({ data: [] as Array<{ name: string }>, error: null }),
  ]);

  if (sourceRes.error) mapDbError(sourceRes.error, 'Failed to load template');
  if (!sourceRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }
  if (input.name !== undefined) {
    if (allNamesRes.error) {
      mapDbError(allNamesRes.error, 'Failed to validate template name');
    }
    if (
      (allNamesRes.data ?? []).some(
        (t) => t.name.toLowerCase() === input.name?.toLowerCase(),
      )
    ) {
      throw new ApiHttpError(
        409,
        'CONFLICT_DUPLICATE',
        `Template "${input.name}" already exists.`,
      );
    }
  }

  const { data: newId, error: rpcError } = await supabase.rpc(
    'duplicate_service_template',
    {
      p_template_id: id,
      p_name: input.name,
    },
  );
  if (rpcError) mapDbError(rpcError, 'Failed to duplicate service template');

  return getSupabaseTemplate(supabase, newId);
}
