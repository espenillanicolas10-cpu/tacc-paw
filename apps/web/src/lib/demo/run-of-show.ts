import crypto from 'node:crypto';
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
import { getDemoServiceDetail } from './scheduling';
import {
  getInternalDemoStore,
  type DemoRunOfShowItemRecord,
  type DemoStoreState,
  type DemoTemplateRecord,
} from './store';

function assertCuePermissions(
  actor: RbacActor,
  input: {
    cueMusic?: string | null;
    cueTech?: string | null;
    cuePresentor?: string | null;
    cueUsher?: string | null;
  },
) {
  const checks: Array<{
    field: keyof typeof input;
    action:
      | 'run_of_show:cue_music'
      | 'run_of_show:cue_tech'
      | 'run_of_show:cue_presentor'
      | 'run_of_show:cue_usher';
    label: string;
  }> = [
    { field: 'cueMusic', action: 'run_of_show:cue_music', label: 'Music cues' },
    { field: 'cueTech', action: 'run_of_show:cue_tech', label: 'Tech cues' },
    {
      field: 'cuePresentor',
      action: 'run_of_show:cue_presentor',
      label: 'Presentor cues',
    },
    { field: 'cueUsher', action: 'run_of_show:cue_usher', label: 'Usher cues' },
  ];

  for (const check of checks) {
    if (input[check.field] !== undefined && !can(actor, check.action)) {
      throw new ApiHttpError(
        403,
        getPermissionDenialCode(actor, check.action),
        `You do not have permission to edit ${check.label}.`,
      );
    }
  }
}

const CUE_FIELD_CHECKS = [
  { field: 'cueMusic', action: 'run_of_show:cue_music', label: 'Music cues' },
  { field: 'cueTech', action: 'run_of_show:cue_tech', label: 'Tech cues' },
  {
    field: 'cuePresentor',
    action: 'run_of_show:cue_presentor',
    label: 'Presentor cues',
  },
  { field: 'cueUsher', action: 'run_of_show:cue_usher', label: 'Usher cues' },
] as const;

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

function buildRunOfShowData(
  store: DemoStoreState,
  serviceId: string,
  startTime: string,
): RunOfShowData {
  const records = store.runOfShowItems
    .filter((i) => i.serviceId === serviceId)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const timeline = computeTimelineTimestamps(
    startTime,
    records.map((r) => ({
      durationSeconds: r.durationSeconds,
      itemType: r.itemType,
    })),
  );

  const songsById = new Map(store.songs.map((s) => [s.id, s]));

  const items: RunOfShowItem[] = records.map((r, idx) => {
    const song = r.songId ? songsById.get(r.songId) : undefined;
    const effectiveKey = r.songKeyOverride ?? song?.defaultKey ?? null;
    return {
      id: r.id,
      serviceId: r.serviceId,
      sortOrder: idx + 1,
      itemType: r.itemType,
      title: r.title,
      durationSeconds: r.durationSeconds,
      startTimestamp: timeline.itemStartTimes[idx] ?? startTime,
      songId: r.songId,
      songTitle: song?.title ?? null,
      songDefaultKey: song?.defaultKey ?? null,
      songKeyOverride: r.songKeyOverride,
      effectiveKey,
      assigneeLabel: r.assigneeLabel,
      cueMusic: r.cueMusic,
      cueTech: r.cueTech,
      cuePresentor: r.cuePresentor,
      cueUsher: r.cueUsher,
    };
  });

  return {
    serviceId,
    startTime,
    estimatedEndTime: timeline.estimatedEndTime,
    totalDurationSeconds: timeline.totalDurationSeconds,
    items,
  };
}

export function getDemoRunOfShow(
  serviceId: string,
  actor: RbacActor,
): RunOfShowData {
  const detail = getDemoServiceDetail(serviceId, actor);
  return buildRunOfShowData(
    getInternalDemoStore(),
    serviceId,
    detail.service.startTime,
  );
}

export function createDemoRunOfShowItem(
  serviceId: string,
  actor: RbacActor,
  input: CreateRunOfShowItemRequest,
): RunOfShowItem {
  if (!can(actor, 'run_of_show:structure_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'run_of_show:structure_edit'),
      'Only Team Leads and Ministry Admins can add run-of-show items.',
    );
  }
  assertCuePermissions(actor, input);

  const store = getInternalDemoStore();
  const service = store.services.find((s) => s.id === serviceId);
  if (!service) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  if (input.songId && !store.songs.some((s) => s.id === input.songId)) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Linked song not found.');
  }

  const existingForService = store.runOfShowItems
    .filter((i) => i.serviceId === serviceId)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const created: DemoRunOfShowItemRecord = {
    id: crypto.randomUUID(),
    serviceId,
    sortOrder: existingForService.length + 1,
    itemType: input.itemType,
    title: input.title,
    durationSeconds: input.durationSeconds,
    songId: input.songId ?? null,
    songKeyOverride: input.songKeyOverride ?? null,
    assigneeLabel: input.assigneeLabel ?? null,
    cueMusic: input.cueMusic ?? null,
    cueTech: input.cueTech ?? null,
    cuePresentor: input.cuePresentor ?? null,
    cueUsher: input.cueUsher ?? null,
  };

  if (input.insertAt !== undefined) {
    const targetIdx = Math.max(
      0,
      Math.min(existingForService.length, input.insertAt - 1),
    );
    existingForService.splice(targetIdx, 0, created);
    existingForService.forEach((item, idx) => {
      item.sortOrder = idx + 1;
    });
  }
  store.runOfShowItems.push(created);

  const data = buildRunOfShowData(store, serviceId, service.startTime);
  const dto = data.items.find((i) => i.id === created.id);
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build item.');
  }
  return dto;
}

export function updateDemoRunOfShowItem(
  itemId: string,
  actor: RbacActor,
  input: UpdateRunOfShowItemRequest,
): RunOfShowItem {
  const store = getInternalDemoStore();
  const item = store.runOfShowItems.find((i) => i.id === itemId);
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

  if (input.songId && !store.songs.some((s) => s.id === input.songId)) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Linked song not found.');
  }

  if (input.itemType !== undefined) item.itemType = input.itemType;
  if (input.title !== undefined) item.title = input.title;
  if (input.durationSeconds !== undefined) {
    item.durationSeconds = input.durationSeconds;
  }
  if (input.songId !== undefined) item.songId = input.songId;
  if (input.songKeyOverride !== undefined) {
    item.songKeyOverride = input.songKeyOverride;
  }
  if (input.assigneeLabel !== undefined) {
    item.assigneeLabel = input.assigneeLabel;
  }
  if (input.cueMusic !== undefined) item.cueMusic = input.cueMusic;
  if (input.cueTech !== undefined) item.cueTech = input.cueTech;
  if (input.cuePresentor !== undefined) item.cuePresentor = input.cuePresentor;
  if (input.cueUsher !== undefined) item.cueUsher = input.cueUsher;

  const service = store.services.find((s) => s.id === item.serviceId);
  if (!service) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  const data = buildRunOfShowData(store, service.id, service.startTime);
  const dto = data.items.find((i) => i.id === item.id);
  if (!dto) {
    throw new ApiHttpError(500, 'INTERNAL_ERROR', 'Failed to build item.');
  }
  return dto;
}

export function deleteDemoRunOfShowItem(
  itemId: string,
  actor: RbacActor,
): { deleted: true; id: string } {
  if (!can(actor, 'run_of_show:structure_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'run_of_show:structure_edit'),
      'Only Team Leads and Ministry Admins can delete run-of-show items.',
    );
  }
  const store = getInternalDemoStore();
  const idx = store.runOfShowItems.findIndex((i) => i.id === itemId);
  if (idx === -1) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Run-of-show item not found.');
  }
  const serviceId = store.runOfShowItems[idx]?.serviceId;
  store.runOfShowItems.splice(idx, 1);

  if (serviceId) {
    store.runOfShowItems
      .filter((i) => i.serviceId === serviceId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .forEach((i, orderIdx) => {
        i.sortOrder = orderIdx + 1;
      });
  }

  return { deleted: true, id: itemId };
}

export function reorderDemoRunOfShow(
  serviceId: string,
  actor: RbacActor,
  orderedItemIds: string[],
): RunOfShowData {
  if (!can(actor, 'run_of_show:structure_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'run_of_show:structure_edit'),
      'Only Team Leads and Ministry Admins can reorder the timeline.',
    );
  }
  const store = getInternalDemoStore();
  const service = store.services.find((s) => s.id === serviceId);
  if (!service) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }

  const serviceItems = store.runOfShowItems.filter(
    (i) => i.serviceId === serviceId,
  );
  const existingSet = new Set(serviceItems.map((i) => i.id));
  const incomingSet = new Set(orderedItemIds);

  if (
    orderedItemIds.length !== serviceItems.length ||
    incomingSet.size !== existingSet.size ||
    !orderedItemIds.every((id) => existingSet.has(id))
  ) {
    throw new ApiHttpError(
      400,
      'VALIDATION_ERROR',
      'orderedItemIds must contain every item ID of the service exactly once.',
    );
  }

  const itemsById = new Map(serviceItems.map((i) => [i.id, i]));
  orderedItemIds.forEach((id, idx) => {
    const item = itemsById.get(id);
    if (item) item.sortOrder = idx + 1;
  });

  return buildRunOfShowData(store, serviceId, service.startTime);
}

export function applyDemoTemplateToService(
  serviceId: string,
  actor: RbacActor,
  input: ApplyTemplateRequest,
): RunOfShowData {
  if (!can(actor, 'run_of_show:structure_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'run_of_show:structure_edit'),
      'Only Team Leads and Ministry Admins can apply templates.',
    );
  }
  const store = getInternalDemoStore();
  const service = store.services.find((s) => s.id === serviceId);
  if (!service) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service not found.');
  }
  const template = store.templates.find((t) => t.id === input.templateId);
  if (!template) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }

  if (input.mode === 'replace') {
    store.runOfShowItems = store.runOfShowItems.filter(
      (i) => i.serviceId !== serviceId,
    );
  }

  const baseOrder =
    input.mode === 'append'
      ? store.runOfShowItems
          .filter((i) => i.serviceId === serviceId)
          .reduce((max, i) => (i.sortOrder > max ? i.sortOrder : max), 0)
      : 0;

  const sortedItems = [...template.items].sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
  sortedItems.forEach((tplItem, idx) => {
    store.runOfShowItems.push({
      id: crypto.randomUUID(),
      serviceId,
      sortOrder: baseOrder + idx + 1,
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

  return buildRunOfShowData(store, serviceId, service.startTime);
}

function buildTemplateDto(record: DemoTemplateRecord): ServiceTemplate {
  const sorted = [...record.items].sort((a, b) => a.sortOrder - b.sortOrder);
  const totalDurationSeconds = sorted.reduce(
    (sum, item) => sum + item.durationSeconds,
    0,
  );
  return {
    id: record.id,
    name: record.name,
    description: record.description,
    defaultStart: record.defaultStart,
    totalDurationSeconds,
    items: sorted.map((item) => ({ ...item })),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function listDemoTemplates(): ServiceTemplate[] {
  const store = getInternalDemoStore();
  return [...store.templates]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(buildTemplateDto);
}

export function getDemoTemplate(id: string): ServiceTemplate {
  const store = getInternalDemoStore();
  const tpl = store.templates.find((t) => t.id === id);
  if (!tpl) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }
  return buildTemplateDto(tpl);
}

export function createDemoTemplate(
  actor: RbacActor,
  input: CreateTemplateRequest,
): ServiceTemplate {
  if (!can(actor, 'template:create_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'template:create_edit'),
      'Only Team Leads and Ministry Admins can create service templates.',
    );
  }
  assertTemplateCreateCuePermissions(actor, input.items);
  const store = getInternalDemoStore();
  if (
    store.templates.some(
      (t) => t.name.toLowerCase() === input.name.toLowerCase(),
    )
  ) {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      `Template "${input.name}" already exists.`,
    );
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const record: DemoTemplateRecord = {
    id,
    name: input.name,
    description: input.description ?? null,
    defaultStart: input.defaultStart ?? null,
    createdAt: now,
    updatedAt: now,
    items: input.items.map((item, idx) => ({
      id: crypto.randomUUID(),
      templateId: id,
      sortOrder: idx + 1,
      itemType: item.itemType,
      title: item.title,
      durationSeconds: item.durationSeconds,
      assigneeLabel: item.assigneeLabel ?? null,
      cueMusic: item.cueMusic ?? null,
      cueTech: item.cueTech ?? null,
      cuePresentor: item.cuePresentor ?? null,
      cueUsher: item.cueUsher ?? null,
    })),
  };
  store.templates.push(record);
  return buildTemplateDto(record);
}

export function updateDemoTemplate(
  id: string,
  actor: RbacActor,
  input: UpdateTemplateRequest,
): ServiceTemplate {
  if (!can(actor, 'template:create_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'template:create_edit'),
      'Only Team Leads and Ministry Admins can edit service templates.',
    );
  }
  const store = getInternalDemoStore();
  const tpl = store.templates.find((t) => t.id === id);
  if (!tpl) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }
  if (
    input.name &&
    store.templates.some(
      (t) => t.id !== id && t.name.toLowerCase() === input.name?.toLowerCase(),
    )
  ) {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      `Template "${input.name}" already exists.`,
    );
  }

  if (input.items !== undefined) {
    if (actor.role !== 'ministry_admin') {
      for (const check of CUE_FIELD_CHECKS) {
        if (can(actor, check.action)) continue;

        // Track multiset counts of existing non-empty values (prevents inventing or duplicating cues onto extra rows)
        const existingCounts = new Map<string, number>();
        const existingByStepCue = new Map<string, number>();
        for (const existing of tpl.items) {
          const val = existing[check.field]?.trim() ?? '';
          if (!val) continue;
          existingCounts.set(val, (existingCounts.get(val) ?? 0) + 1);
          const stepKey = `${existing.itemType}:${existing.title.trim().toLowerCase()}`;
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

        // Deny inventing new values or duplicating an existing cue onto extra rows
        for (const [val, count] of incomingCounts.entries()) {
          if (count > (existingCounts.get(val) ?? 0)) {
            throw new ApiHttpError(
              403,
              getPermissionDenialCode(actor, check.action),
              `You do not have permission to edit ${check.label}.`,
            );
          }
        }

        // Deny erasing/clearing another team's cue on a step that is still present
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
  }

  if (input.name !== undefined) tpl.name = input.name;
  if (input.description !== undefined) tpl.description = input.description;
  if (input.defaultStart !== undefined) tpl.defaultStart = input.defaultStart;
  if (input.items !== undefined) {
    tpl.items = input.items.map((item, idx) => ({
      id: crypto.randomUUID(),
      templateId: id,
      sortOrder: idx + 1,
      itemType: item.itemType,
      title: item.title,
      durationSeconds: item.durationSeconds,
      assigneeLabel: item.assigneeLabel ?? null,
      cueMusic: item.cueMusic ?? null,
      cueTech: item.cueTech ?? null,
      cuePresentor: item.cuePresentor ?? null,
      cueUsher: item.cueUsher ?? null,
    }));
  }
  tpl.updatedAt = new Date().toISOString();
  return buildTemplateDto(tpl);
}

export function deleteDemoTemplate(
  id: string,
  actor: RbacActor,
): { deleted: true; id: string } {
  if (!can(actor, 'template:delete')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'template:delete'),
      'Only Ministry Admins can delete service templates.',
    );
  }
  const store = getInternalDemoStore();
  const idx = store.templates.findIndex((t) => t.id === id);
  if (idx === -1) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }
  store.templates.splice(idx, 1);
  return { deleted: true, id };
}

function buildDuplicateTemplateName(
  sourceName: string,
  existingNamesLower: Set<string>,
): string {
  const maxLen = 100;
  for (let counter = 1; counter < 1000; counter += 1) {
    const suffix = counter === 1 ? ' (Copy)' : ` (Copy ${counter})`;
    const base =
      sourceName.length + suffix.length > maxLen
        ? sourceName.slice(0, maxLen - suffix.length).trimEnd()
        : sourceName;
    const candidate = `${base}${suffix}`;
    if (!existingNamesLower.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `${sourceName.slice(0, maxLen - 12).trimEnd()} (${crypto.randomUUID().slice(0, 8)})`;
}

export function duplicateDemoTemplate(
  id: string,
  actor: RbacActor,
  input: DuplicateTemplateRequest = {},
): ServiceTemplate {
  if (!can(actor, 'template:create_edit')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'template:create_edit'),
      'Only Team Leads and Ministry Admins can duplicate service templates.',
    );
  }
  const store = getInternalDemoStore();
  const source = store.templates.find((t) => t.id === id);
  if (!source) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Service template not found.');
  }

  let nextName: string;
  if (input.name !== undefined) {
    if (
      store.templates.some(
        (t) => t.name.toLowerCase() === input.name?.toLowerCase(),
      )
    ) {
      throw new ApiHttpError(
        409,
        'CONFLICT_DUPLICATE',
        `Template "${input.name}" already exists.`,
      );
    }
    nextName = input.name;
  } else {
    const existingNamesLower = new Set(
      store.templates.map((t) => t.name.toLowerCase()),
    );
    nextName = buildDuplicateTemplateName(source.name, existingNamesLower);
  }

  const now = new Date().toISOString();
  const newId = crypto.randomUUID();
  const record: DemoTemplateRecord = {
    id: newId,
    name: nextName,
    description: source.description,
    defaultStart: source.defaultStart,
    createdAt: now,
    updatedAt: now,
    items: source.items
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item, idx) => ({
        id: crypto.randomUUID(),
        templateId: newId,
        sortOrder: idx + 1,
        itemType: item.itemType,
        title: item.title,
        durationSeconds: item.durationSeconds,
        assigneeLabel: item.assigneeLabel,
        cueMusic: item.cueMusic,
        cueTech: item.cueTech,
        cuePresentor: item.cuePresentor,
        cueUsher: item.cueUsher,
      })),
  };
  store.templates.push(record);
  return buildTemplateDto(record);
}
