'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  can,
  computeTimelineTimestamps,
  formatDurationLabel,
  runOfShowResponseSchema,
  servicesListResponseSchema,
  templateDetailResponseSchema,
  templatesListResponseSchema,
  type RunItemType,
  type ServiceSummary,
  type ServiceTemplate,
  type TemplateItemInput,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { useDialogBehavior } from '@/lib/ui/useDialogBehavior';

interface DraftTemplateItem {
  key: string;
  itemType: RunItemType;
  title: string;
  durationMinutes: string;
  assigneeLabel: string;
  cueMusic: string;
  cueTech: string;
  cuePresentor: string;
  cueUsher: string;
  showCues: boolean;
}

interface BuilderSnapshot {
  name: string;
  description: string;
  defaultStart: string;
  items: Array<{
    itemType: RunItemType;
    title: string;
    durationMinutes: string;
    assigneeLabel: string;
    cueMusic: string;
    cueTech: string;
    cuePresentor: string;
    cueUsher: string;
  }>;
}

interface ValidationErrors {
  name?: string;
  steps: Record<string, string>;
}

const ITEM_TYPE_LABELS: Record<RunItemType, string> = {
  song: 'Song',
  segment: 'Segment',
  header: 'Header',
};

const ITEM_TYPE_BADGE_CLASSES: Record<RunItemType, string> = {
  song: 'bg-[#F15A24]/15 text-[#9E2F0A] dark:text-[#FF9870]',
  segment: 'bg-sky-500/15 text-sky-800 dark:text-sky-300',
  header: 'bg-[#FBB03B]/20 text-[#8A4A00] dark:text-[#FFD175]',
};

const CUE_META = [
  {
    field: 'cueMusic',
    short: 'M',
    label: 'Music',
    owner: 'Music Lead / Admin',
    pillClass: 'bg-[#F15A24]/15 text-[#9E2F0A] dark:text-[#FF9870]',
    labelClass: 'text-[#9E2F0A] dark:text-[#FF9870]',
    placeholder: 'e.g. Keys pad in G, build drums on Chorus 2',
  },
  {
    field: 'cueTech',
    short: 'T',
    label: 'Tech',
    owner: 'Production Lead / Admin',
    pillClass: 'bg-sky-500/15 text-sky-800 dark:text-sky-300',
    labelClass: 'text-sky-800 dark:text-sky-300',
    placeholder: 'e.g. Warm stage wash, unmute WL mic',
  },
  {
    field: 'cuePresentor',
    short: 'P',
    label: 'Presentor',
    owner: 'Production Lead / Admin',
    pillClass: 'bg-violet-500/15 text-violet-800 dark:text-violet-300',
    labelClass: 'text-violet-800 dark:text-violet-300',
    placeholder: 'e.g. Lower thirds + lyrics slide',
  },
  {
    field: 'cueUsher',
    short: 'U',
    label: 'Usher',
    owner: 'Ushering Lead / Admin',
    pillClass: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
    labelClass: 'text-emerald-800 dark:text-emerald-300',
    placeholder: 'e.g. Close doors / prep offering baskets',
  },
] as const;

const DRAFT_STORAGE_PREFIX = 'paw_tpl_draft_';
const CARD_STEP_PREVIEW_LIMIT = 6;

let draftKeySeq = 1;

function nextDraftKey(): string {
  draftKeySeq += 1;
  return `tpl-step-${draftKeySeq}`;
}

function createDraftItem(itemType: RunItemType): DraftTemplateItem {
  return {
    key: nextDraftKey(),
    itemType,
    title: '',
    durationMinutes: itemType === 'header' ? '0' : '5',
    assigneeLabel: itemType === 'song' ? 'Worship Leader' : '',
    cueMusic: '',
    cueTech: '',
    cuePresentor: '',
    cueUsher: '',
    showCues: false,
  };
}

function toDurationSeconds(durationMinutes: string): number {
  const parsed = Number.parseFloat(durationMinutes);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.max(0, Math.min(14_400, Math.round(parsed * 60)));
}

function countFilledCues(item: {
  cueMusic?: string | null;
  cueTech?: string | null;
  cuePresentor?: string | null;
  cueUsher?: string | null;
}): number {
  let count = 0;
  if (item.cueMusic?.trim()) count += 1;
  if (item.cueTech?.trim()) count += 1;
  if (item.cuePresentor?.trim()) count += 1;
  if (item.cueUsher?.trim()) count += 1;
  return count;
}

function normalizeOptional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function draftFromTemplate(tpl: ServiceTemplate): DraftTemplateItem[] {
  if (tpl.items.length === 0) return [createDraftItem('segment')];
  return tpl.items.map((item) => {
    const mins =
      item.durationSeconds > 0
        ? String(Math.round((item.durationSeconds / 60) * 100) / 100)
        : '0';
    return {
      key: nextDraftKey(),
      itemType: item.itemType,
      title: item.title,
      durationMinutes: mins,
      assigneeLabel: item.assigneeLabel ?? '',
      cueMusic: item.cueMusic ?? '',
      cueTech: item.cueTech ?? '',
      cuePresentor: item.cuePresentor ?? '',
      cueUsher: item.cueUsher ?? '',
      showCues: false, // Progressive disclosure: collapsed by default on Edit
    };
  });
}

function makeSnapshot(
  name: string,
  description: string,
  defaultStart: string,
  items: DraftTemplateItem[],
): string {
  const snap: BuilderSnapshot = {
    name,
    description,
    defaultStart,
    items: items.map((item) => ({
      itemType: item.itemType,
      title: item.title,
      durationMinutes: item.durationMinutes,
      assigneeLabel: item.assigneeLabel,
      cueMusic: item.cueMusic,
      cueTech: item.cueTech,
      cuePresentor: item.cuePresentor,
      cueUsher: item.cueUsher,
    })),
  };
  return JSON.stringify(snap);
}

function storageKeyFor(editingId: string | null): string {
  return `${DRAFT_STORAGE_PREFIX}${editingId ?? 'new'}`;
}

export function TemplatesWorkspace() {
  const { actor, me } = useApp();
  const canCreate = actor ? can(actor, 'template:create_edit') : false;
  const canDelete = actor ? can(actor, 'template:delete') : false;
  const canApply = actor ? can(actor, 'run_of_show:structure_edit') : false;
  const canCueMusic = actor ? can(actor, 'run_of_show:cue_music') : false;
  const canCueTech = actor ? can(actor, 'run_of_show:cue_tech') : false;
  const canCuePresentor = actor
    ? can(actor, 'run_of_show:cue_presentor')
    : false;
  const canCueUsher = actor ? can(actor, 'run_of_show:cue_usher') : false;

  const cuePermissionMap = useMemo(
    () => ({
      cueMusic: canCueMusic,
      cueTech: canCueTech,
      cuePresentor: canCuePresentor,
      cueUsher: canCueUsher,
    }),
    [canCueMusic, canCueTech, canCuePresentor, canCueUsher],
  );

  const formRef = useRef<HTMLFormElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null);
  const cancelReplaceApplyRef = useRef<HTMLButtonElement | null>(null);

  const [templates, setTemplates] = useState<ServiceTemplate[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Card UI state
  const [expandedCuesCards, setExpandedCuesCards] = useState<Set<string>>(
    () => new Set(),
  );
  const [expandedStepsCards, setExpandedStepsCards] = useState<Set<string>>(
    () => new Set(),
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  // Apply-to-Service inline picker state
  const [applyOpenId, setApplyOpenId] = useState<string | null>(null);
  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [servicesLoaded, setServicesLoaded] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [applyMode, setApplyMode] = useState<'replace' | 'append'>('append');
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [confirmReplaceApply, setConfirmReplaceApply] = useState(false);
  const [targetServicePreview, setTargetServicePreview] = useState<{
    serviceId: string;
    itemCount: number;
    songCount: number;
    loading: boolean;
  } | null>(null);

  // Drawer Flow Builder state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    null,
  );
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [defaultStart, setDefaultStart] = useState('09:00');
  const [draftItems, setDraftItems] = useState<DraftTemplateItem[]>([]);
  const [baselineSnapshot, setBaselineSnapshot] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [restoredNotice, setRestoredNotice] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ValidationErrors>({
    steps: {},
  });
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  // Page-level feedback notice
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
    linkHref?: string;
    linkLabel?: string;
  } | null>(null);

  const currentSnapshot = useMemo(
    () =>
      builderOpen
        ? makeSnapshot(name, description, defaultStart, draftItems)
        : '',
    [builderOpen, name, description, defaultStart, draftItems],
  );
  const isDirty = builderOpen && currentSnapshot !== baselineSnapshot;

  const loadTemplates = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!actor || actor.status !== 'active') return;
      if (!options?.silent) {
        setLoadState('loading');
      }
      setLoadError(null);
      try {
        const res = await fetch('/api/v1/templates', { cache: 'no-store' });
        if (!res.ok) {
          if (!options?.silent) {
            setLoadError('Unable to load service templates. Please try again.');
            setLoadState('error');
          }
          return;
        }
        const parsed = templatesListResponseSchema.parse(await res.json());
        setTemplates(parsed.data);
        setLoadState('ready');
      } catch {
        if (!options?.silent) {
          setLoadError(
            'Could not reach the server. Check your connection and try again.',
          );
          setLoadState('error');
        }
      }
    },
    [actor],
  );

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates, me?.profile.id, me?.profile.role]);

  // Focus cancel on inline delete confirmation
  useEffect(() => {
    if (confirmDeleteId) {
      requestAnimationFrame(() => cancelDeleteRef.current?.focus());
    }
  }, [confirmDeleteId]);

  // Focus Keep Existing on destructive Replace confirmation
  useEffect(() => {
    if (confirmReplaceApply) {
      requestAnimationFrame(() => cancelReplaceApplyRef.current?.focus());
    }
  }, [confirmReplaceApply]);

  // Fetch target service Run-of-Show preview when Apply picker is open
  useEffect(() => {
    if (!applyOpenId || !selectedServiceId) {
      setTargetServicePreview(null);
      return;
    }
    let cancelled = false;
    setTargetServicePreview({
      serviceId: selectedServiceId,
      itemCount: 0,
      songCount: 0,
      loading: true,
    });
    void (async () => {
      try {
        const res = await fetch(
          `/api/v1/services/${selectedServiceId}/run-of-show`,
          { cache: 'no-store' },
        );
        if (!res.ok || cancelled) return;
        const parsed = runOfShowResponseSchema.parse(await res.json());
        if (cancelled) return;
        setTargetServicePreview({
          serviceId: selectedServiceId,
          itemCount: parsed.data.items.length,
          songCount: parsed.data.items.filter((item) => item.songId !== null)
            .length,
          loading: false,
        });
      } catch {
        if (!cancelled) {
          setTargetServicePreview(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyOpenId, selectedServiceId]);

  // Autosave dirty builder drafts to sessionStorage
  useEffect(() => {
    if (!builderOpen) return;
    try {
      const key = storageKeyFor(editingTemplateId);
      if (isDirty) {
        sessionStorage.setItem(key, currentSnapshot);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [builderOpen, editingTemplateId, isDirty, currentSnapshot]);

  // Warn on tab close/refresh when dirty
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const clearDraftStorage = useCallback((editingId: string | null) => {
    try {
      sessionStorage.removeItem(storageKeyFor(editingId));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const closeBuilderImmediately = useCallback(() => {
    clearDraftStorage(editingTemplateId);
    setBuilderOpen(false);
    setEditingTemplateId(null);
    setName('');
    setDescription('');
    setDefaultStart('09:00');
    setDraftItems([]);
    setBaselineSnapshot('');
    setConfirmDiscard(false);
    setRestoredNotice(false);
    setDrawerError(null);
    setFieldErrors({ steps: {} });
  }, [clearDraftStorage, editingTemplateId]);

  const requestCloseBuilder = useCallback(() => {
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    closeBuilderImmediately();
  }, [isDirty, closeBuilderImmediately]);

  useDialogBehavior({
    open: builderOpen,
    containerRef: formRef,
    initialFocusRef: nameInputRef,
    onEscape: () => {
      if (confirmDiscard) {
        setConfirmDiscard(false);
      } else {
        requestCloseBuilder();
      }
    },
  });

  // Cmd/Ctrl+S save shortcut inside Slide-Over Drawer
  useEffect(() => {
    if (!builderOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 's'
      ) {
        event.preventDefault();
        formRef.current?.requestSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [builderOpen]);

  function loadBuilderWithFallback(
    targetId: string | null,
    defaults: {
      name: string;
      description: string;
      defaultStart: string;
      items: DraftTemplateItem[];
    },
  ) {
    const base = makeSnapshot(
      defaults.name,
      defaults.description,
      defaults.defaultStart,
      defaults.items,
    );
    let nextState = defaults;
    let restored = false;

    try {
      const savedRaw = sessionStorage.getItem(storageKeyFor(targetId));
      if (savedRaw && savedRaw !== base) {
        const parsed = JSON.parse(savedRaw) as BuilderSnapshot;
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
          nextState = {
            name: parsed.name ?? defaults.name,
            description: parsed.description ?? defaults.description,
            defaultStart: parsed.defaultStart ?? defaults.defaultStart,
            items: parsed.items.map((item) => ({
              key: nextDraftKey(),
              itemType: item.itemType,
              title: item.title,
              durationMinutes: item.durationMinutes,
              assigneeLabel: item.assigneeLabel,
              cueMusic: item.cueMusic,
              cueTech: item.cueTech,
              cuePresentor: item.cuePresentor,
              cueUsher: item.cueUsher,
              showCues: false,
            })),
          };
          restored = true;
        }
      }
    } catch {
      // Ignore corrupt draft storage
    }

    setEditingTemplateId(targetId);
    setName(nextState.name);
    setDescription(nextState.description);
    setDefaultStart(nextState.defaultStart);
    setDraftItems(nextState.items);
    setBaselineSnapshot(base);
    setConfirmDiscard(false);
    setRestoredNotice(restored);
    setDrawerError(null);
    setFieldErrors({ steps: {} });
    setBuilderOpen(true);
    requestAnimationFrame(() => nameInputRef.current?.focus());
  }

  function openNewBuilder() {
    loadBuilderWithFallback(null, {
      name: '',
      description: '',
      defaultStart: '09:00',
      items: [{ ...createDraftItem('song'), title: 'Opening Worship' }],
    });
  }

  function openEditBuilder(tpl: ServiceTemplate) {
    loadBuilderWithFallback(tpl.id, {
      name: tpl.name,
      description: tpl.description ?? '',
      defaultStart: tpl.defaultStart ? tpl.defaultStart.slice(0, 5) : '09:00',
      items: draftFromTemplate(tpl),
    });
  }

  async function handleDuplicateTemplate(tpl: ServiceTemplate) {
    setDuplicatingId(tpl.id);
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/templates/${tpl.id}/duplicate`, {
        method: 'POST',
      });
      const json: unknown = await res.json();
      if (!res.ok) {
        const errBody = json as { error?: { message?: string } };
        setNotice({
          type: 'error',
          text: errBody.error?.message ?? 'Could not duplicate template.',
        });
        return;
      }

      const created = templateDetailResponseSchema.parse(json).data;
      setTemplates((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setNotice({
        type: 'success',
        text: `Duplicated "${created.name}".`,
      });
      openEditBuilder(created);
      void loadTemplates({ silent: true });
    } catch {
      setNotice({
        type: 'error',
        text: 'Network error while duplicating template. Please try again.',
      });
    } finally {
      setDuplicatingId(null);
      setBusy(false);
    }
  }

  function updateDraftItem(key: string, patch: Partial<DraftTemplateItem>) {
    setDraftItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
    if (patch.title !== undefined) {
      setFieldErrors((prev) => {
        if (!prev.steps[key]) return prev;
        const nextSteps = { ...prev.steps };
        delete nextSteps[key];
        return { ...prev, steps: nextSteps };
      });
    }
  }

  function changeDraftItemType(key: string, itemType: RunItemType) {
    setDraftItems((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        let nextMinutes = item.durationMinutes;
        if (itemType === 'header') {
          nextMinutes = '0';
        } else if (toDurationSeconds(item.durationMinutes) === 0) {
          nextMinutes = '5';
        }
        return { ...item, itemType, durationMinutes: nextMinutes };
      }),
    );
  }

  function addDraftItem(itemType: RunItemType) {
    setDraftItems((prev) => [...prev, createDraftItem(itemType)]);
  }

  function duplicateDraftItem(index: number) {
    setDraftItems((prev) => {
      const source = prev[index];
      if (!source) return prev;
      const copy: DraftTemplateItem = {
        ...source,
        key: nextDraftKey(),
      };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  }

  function moveDraftItem(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    setDraftItems((prev) => {
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      const current = next[index];
      const target = next[targetIndex];
      if (!current || !target) return prev;
      next[index] = target;
      next[targetIndex] = current;
      return next;
    });
  }

  function handleDropStep(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    setDraftItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      if (!moved) return prev;
      next.splice(targetIndex, 0, moved);
      return next;
    });
    setDragIndex(null);
  }

  function removeDraftItem(key: string) {
    setDraftItems((prev) =>
      prev.length <= 1 ? prev : prev.filter((item) => item.key !== key),
    );
  }

  const allCuesExpanded =
    draftItems.length > 0 && draftItems.every((item) => item.showCues);

  function toggleAllCues() {
    const nextValue = !allCuesExpanded;
    setDraftItems((prev) =>
      prev.map((item) => ({ ...item, showCues: nextValue })),
    );
  }

  const draftTimeline = computeTimelineTimestamps(
    defaultStart || '09:00',
    draftItems.map((item) => ({
      itemType: item.itemType,
      durationSeconds:
        item.itemType === 'header' ? 0 : toDurationSeconds(item.durationMinutes),
    })),
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setDrawerError(null);

    const errors: ValidationErrors = { steps: {} };
    let firstInvalidId: string | null = null;

    if (name.trim().length < 2) {
      errors.name = 'Template name must be at least 2 characters.';
      firstInvalidId = 'tpl-name-input';
    }

    draftItems.forEach((step) => {
      if (step.title.trim().length < 2) {
        errors.steps[step.key] = 'Title must be at least 2 characters.';
        if (!firstInvalidId) {
          firstInvalidId = `tpl-step-title-${step.key}`;
        }
      }
    });

    setFieldErrors(errors);
    if (firstInvalidId) {
      setDrawerError('Fix the highlighted fields before saving.');
      requestAnimationFrame(() => {
        document.getElementById(firstInvalidId ?? '')?.focus();
      });
      return;
    }

    const itemsPayload: TemplateItemInput[] = draftItems.map((item) => ({
      itemType: item.itemType,
      title: item.title.trim(),
      durationSeconds:
        item.itemType === 'header' ? 0 : toDurationSeconds(item.durationMinutes),
      assigneeLabel:
        item.itemType === 'header'
          ? null
          : normalizeOptional(item.assigneeLabel),
      cueMusic: normalizeOptional(item.cueMusic),
      cueTech: normalizeOptional(item.cueTech),
      cuePresentor: normalizeOptional(item.cuePresentor),
      cueUsher: normalizeOptional(item.cueUsher),
    }));

    const isEditing = Boolean(editingTemplateId);
    const url = isEditing
      ? `/api/v1/templates/${editingTemplateId}`
      : '/api/v1/templates';
    const method = isEditing ? 'PATCH' : 'POST';

    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: normalizeOptional(description),
          defaultStart: defaultStart || null,
          items: itemsPayload,
        }),
      });
      const json: unknown = await res.json();
      if (!res.ok) {
        const errBody = json as { error?: { message?: string } };
        setDrawerError(
          errBody.error?.message ??
            (isEditing
              ? 'Could not update template.'
              : 'Could not create template.'),
        );
        return;
      }

      templateDetailResponseSchema.parse(json);
      closeBuilderImmediately();
      setNotice({
        type: 'success',
        text: isEditing
          ? 'Service template updated.'
          : 'Service template created.',
        linkHref: isEditing ? undefined : '/services',
        linkLabel: isEditing ? undefined : 'Apply in Services',
      });
      await loadTemplates({ silent: true });
    } catch {
      setDrawerError('Network error while saving template. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(tpl: ServiceTemplate) {
    setDeletingId(tpl.id);
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/templates/${tpl.id}`, {
        method: 'DELETE',
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not delete template.',
        });
        return;
      }
      if (editingTemplateId === tpl.id) {
        closeBuilderImmediately();
      }
      setConfirmDeleteId(null);
      setNotice({ type: 'success', text: `Deleted "${tpl.name}".` });
      await loadTemplates({ silent: true });
    } catch {
      setNotice({
        type: 'error',
        text: 'Network error while deleting template. Please try again.',
      });
    } finally {
      setDeletingId(null);
      setBusy(false);
    }
  }

  async function openApplyPicker(tplId: string) {
    if (applyOpenId === tplId) {
      setApplyOpenId(null);
      setConfirmReplaceApply(false);
      return;
    }
    setApplyOpenId(tplId);
    setApplyMode('append');
    setConfirmReplaceApply(false);
    if (!servicesLoaded) {
      try {
        const res = await fetch('/api/v1/services', { cache: 'no-store' });
        if (res.ok) {
          const list = servicesListResponseSchema.parse(await res.json()).data;
          setServices(list);
          setSelectedServiceId(list[0]?.id ?? '');
          setServicesLoaded(true);
        }
      } catch {
        setNotice({
          type: 'error',
          text: 'Could not load services for one-click apply.',
        });
      }
    }
  }

  async function handleApplyTemplate(tpl: ServiceTemplate) {
    if (!selectedServiceId) return;
    setApplyingId(tpl.id);
    setBusy(true);
    try {
      const res = await fetch(
        `/api/v1/services/${selectedServiceId}/apply-template`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ templateId: tpl.id, mode: applyMode }),
        },
      );
      if (!res.ok) {
        const body = (await res.json()) as { error?: { message?: string } };
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not apply template to service.',
        });
        return;
      }
      const targetSvc = services.find((s) => s.id === selectedServiceId);
      setApplyOpenId(null);
      setConfirmReplaceApply(false);
      setNotice({
        type: 'success',
        text: `Applied "${tpl.name}" (${applyMode}) to ${targetSvc?.title ?? 'service'}.`,
        linkHref: `/services/${selectedServiceId}`,
        linkLabel: 'Open Run-of-Show',
      });
    } catch {
      setNotice({
        type: 'error',
        text: 'Network error while applying template. Please try again.',
      });
    } finally {
      setApplyingId(null);
      setBusy(false);
    }
  }

  function toggleCardSet(
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string,
  ) {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (tpl) =>
        tpl.name.toLowerCase().includes(q) ||
        (tpl.description ?? '').toLowerCase().includes(q) ||
        tpl.items.some((item) => item.title.toLowerCase().includes(q)),
    );
  }, [templates, searchQuery]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Service Templates
            </h1>
            {!canCreate && (
              <span className="rounded-full border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--tacc-text-muted)]">
                View only
              </span>
            )}
          </div>
          <p className="mt-1 max-w-xl text-sm text-[var(--tacc-text-muted)] text-pretty">
            {canCreate
              ? 'Reusable multi-step flows with default durations, assignees, and per-team cues that apply to any service in one click.'
              : 'Standard TACC service flows with default durations, assignees, and per-team cues for each worship team.'}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openNewBuilder}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] transition-colors hover:bg-[#FBB03B] md:min-h-10"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span>New Template</span>
          </button>
        )}
      </header>

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/40 dark:text-emerald-300'
              : 'border-red-600/40 bg-red-500/10 text-[var(--tacc-danger-text)]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>{notice.text}</span>
            {notice.linkHref && notice.linkLabel && (
              <Link
                href={notice.linkHref}
                className="font-semibold underline underline-offset-2"
              >
                {notice.linkLabel}
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="inline-flex min-h-11 items-center rounded px-2 text-xs font-medium underline md:min-h-8"
          >
            Dismiss
          </button>
        </div>
      )}

      {templates.length >= 6 && (
        <div className="max-w-sm">
          <label htmlFor="tpl-search" className="sr-only">
            Search service templates
          </label>
          <input
            id="tpl-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search templates or steps..."
            className="h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 text-base md:h-10 md:text-sm"
          />
        </div>
      )}

      {loadState === 'loading' ? (
        <div
          aria-label="Loading templates"
          className="grid items-start gap-4 lg:grid-cols-2"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
            >
              <div className="h-5 w-44 animate-pulse rounded bg-[var(--tacc-surface-muted)]" />
              <div className="h-4 w-full animate-pulse rounded bg-[var(--tacc-surface-muted)]" />
              <div className="h-12 w-full animate-pulse rounded-lg bg-[var(--tacc-surface-muted)]" />
              <div className="h-12 w-full animate-pulse rounded-lg bg-[var(--tacc-surface-muted)]" />
            </div>
          ))}
        </div>
      ) : loadState === 'error' ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-xl border border-red-600/40 bg-red-500/10 p-6 text-sm text-[var(--tacc-danger-text)]"
        >
          <p className="font-semibold">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadTemplates()}
            className="inline-flex min-h-11 items-center rounded-lg border border-current px-4 py-2 text-sm font-semibold hover:bg-red-500/10 md:min-h-9"
          >
            Retry
          </button>
        </div>
      ) : filteredTemplates.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center text-sm text-[var(--tacc-text-muted)]">
          {searchQuery.trim()
            ? `No templates match "${searchQuery.trim()}".`
            : 'No service templates yet.'}
          {!searchQuery.trim() && canCreate
            ? ' Click "New Template" to build your first flow.'
            : ''}
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {filteredTemplates.map((tpl) => {
            const timeline = computeTimelineTimestamps(
              tpl.defaultStart ?? '09:00',
              tpl.items.map((item) => ({
                itemType: item.itemType,
                durationSeconds: item.durationSeconds,
              })),
            );
            const hasAnyCues = tpl.items.some(
              (item) => countFilledCues(item) > 0,
            );
            const showAllSteps = expandedStepsCards.has(tpl.id);
            const visibleItems = showAllSteps
              ? tpl.items
              : tpl.items.slice(0, CARD_STEP_PREVIEW_LIMIT);
            const hiddenStepCount = tpl.items.length - visibleItems.length;
            const cuesVisible = expandedCuesCards.has(tpl.id);
            const isConfirmingDelete = confirmDeleteId === tpl.id;
            const isDeleting = deletingId === tpl.id;
            const isApplyOpen = applyOpenId === tpl.id;

            return (
              <section
                key={tpl.id}
                className="flex min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold leading-snug">
                      {tpl.name}
                    </h2>
                    {tpl.description && (
                      <p className="mt-1 text-sm leading-relaxed text-[var(--tacc-text-muted)] text-pretty">
                        {tpl.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {tpl.defaultStart && (
                      <span className="rounded bg-[var(--tacc-surface-muted)] px-2 py-0.5 text-xs font-medium text-[var(--tacc-text-muted)] tabular-nums">
                        {tpl.defaultStart.slice(0, 5)}
                      </span>
                    )}
                    <span className="rounded bg-[#FBB03B]/20 px-2 py-0.5 text-xs font-semibold text-[#8A4A00] tabular-nums dark:text-[#FFD175]">
                      {formatDurationLabel(tpl.totalDurationSeconds)}
                    </span>
                  </div>
                </div>

                <ul className="divide-y divide-[var(--tacc-border)]/70 rounded-lg bg-[var(--tacc-surface-muted)]/45">
                  {visibleItems.map((item, idx) => {
                    const startAt = timeline.itemStartTimes[idx] ?? '';
                    const presentCues = CUE_META.filter(
                      (c) => (item[c.field] ?? '').trim().length > 0,
                    );

                    return (
                      <li
                        key={item.id}
                        className="flex min-w-0 flex-col gap-1.5 px-3 py-2.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            {tpl.defaultStart && (
                              <span className="shrink-0 font-mono text-xs text-[var(--tacc-text-muted)] tabular-nums">
                                {startAt}
                              </span>
                            )}
                            <span
                              className={`inline-flex w-[68px] shrink-0 justify-center rounded px-1.5 py-0.5 text-xs font-semibold ${ITEM_TYPE_BADGE_CLASSES[item.itemType]}`}
                            >
                              {ITEM_TYPE_LABELS[item.itemType]}
                            </span>
                            <span className="min-w-0 truncate font-medium text-[var(--tacc-text)]">
                              {item.title}
                            </span>
                          </div>
                          {item.itemType !== 'header' && (
                            <span className="shrink-0 font-mono text-xs text-[var(--tacc-text-muted)] tabular-nums">
                              {formatDurationLabel(item.durationSeconds)}
                            </span>
                          )}
                        </div>

                        {(item.assigneeLabel ||
                          (!cuesVisible && presentCues.length > 0)) && (
                          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-[var(--tacc-text-muted)]">
                              {item.assigneeLabel ?? ''}
                            </span>
                            {!cuesVisible && presentCues.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                {presentCues.map((cue) => (
                                  <span
                                    key={cue.field}
                                    aria-label={`${cue.label} cue included`}
                                    className={`rounded px-1.5 py-0.5 text-xs font-semibold ${cue.pillClass}`}
                                  >
                                    {cue.short}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {cuesVisible && presentCues.length > 0 && (
                          <dl
                            id={`card-cues-${tpl.id}-${idx}`}
                            className="mt-1 flex flex-col gap-1 border-t border-[var(--tacc-border)]/50 pt-1.5 text-xs"
                          >
                            {presentCues.map((cue) => (
                              <div
                                key={cue.field}
                                className="flex flex-col gap-0.5 sm:flex-row sm:gap-2"
                              >
                                <dt
                                  className={`shrink-0 font-semibold ${cue.labelClass}`}
                                >
                                  {cue.label}:
                                </dt>
                                <dd className="min-w-0 break-words text-[var(--tacc-text)]">
                                  {item[cue.field]}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <div className="flex flex-wrap items-center gap-2">
                  {hiddenStepCount > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleCardSet(setExpandedStepsCards, tpl.id)}
                      className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-semibold text-[var(--tacc-accent-text)] hover:bg-[var(--tacc-surface-muted)] md:min-h-8"
                    >
                      Show all {tpl.items.length} steps
                    </button>
                  )}
                  {showAllSteps && tpl.items.length > CARD_STEP_PREVIEW_LIMIT && (
                    <button
                      type="button"
                      onClick={() => toggleCardSet(setExpandedStepsCards, tpl.id)}
                      className="inline-flex min-h-11 items-center rounded-lg px-2.5 text-xs font-semibold text-[var(--tacc-accent-text)] hover:bg-[var(--tacc-surface-muted)] md:min-h-8"
                    >
                      Show fewer
                    </button>
                  )}
                  {hasAnyCues && (
                    <button
                      type="button"
                      aria-expanded={cuesVisible}
                      aria-controls={`card-cues-${tpl.id}-0`}
                      onClick={() => toggleCardSet(setExpandedCuesCards, tpl.id)}
                      className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-3 text-xs font-medium text-[var(--tacc-text)] transition-colors hover:bg-[var(--tacc-surface-muted)] md:min-h-8"
                    >
                      {cuesVisible ? 'Hide Cues' : 'View Cues'}
                    </button>
                  )}
                </div>

                {isApplyOpen && canApply && (
                  <div className="flex flex-col gap-2.5 rounded-lg bg-[var(--tacc-surface-muted)]/70 p-3">
                    <p className="text-xs font-semibold text-[var(--tacc-text)]">
                      Apply to a Service
                    </p>
                    {services.length === 0 ? (
                      <p className="text-xs text-[var(--tacc-text-muted)]">
                        {servicesLoaded
                          ? 'No services available yet.'
                          : 'Loading services...'}
                      </p>
                    ) : (
                      <>
                        <select
                          aria-label="Choose service"
                          value={selectedServiceId}
                          onChange={(e) => {
                            setSelectedServiceId(e.target.value);
                            setConfirmReplaceApply(false);
                          }}
                          className="h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-2.5 text-base md:h-9 md:text-sm"
                        >
                          {services.map((svc) => (
                            <option key={svc.id} value={svc.id}>
                              {svc.serviceDate} · {svc.title}
                            </option>
                          ))}
                        </select>

                        {applyMode === 'append' &&
                          targetServicePreview?.serviceId ===
                            selectedServiceId &&
                          !targetServicePreview.loading && (
                            <p className="text-xs text-[var(--tacc-text-muted)]">
                              Adds {tpl.items.length}{' '}
                              {tpl.items.length === 1 ? 'step' : 'steps'} after{' '}
                              {targetServicePreview.itemCount} existing{' '}
                              {targetServicePreview.itemCount === 1
                                ? 'item'
                                : 'items'}
                              .
                            </p>
                          )}

                        {applyMode === 'replace' &&
                          targetServicePreview?.serviceId ===
                            selectedServiceId &&
                          !targetServicePreview.loading &&
                          targetServicePreview.itemCount > 0 && (
                            <p
                              role="alert"
                              className="rounded-lg border border-red-600/40 bg-red-500/10 px-2.5 py-2 text-xs font-medium text-[var(--tacc-danger-text)]"
                            >
                              Replaces all {targetServicePreview.itemCount}{' '}
                              existing Run-of-Show{' '}
                              {targetServicePreview.itemCount === 1
                                ? 'item'
                                : 'items'}
                              {targetServicePreview.songCount > 0
                                ? ` (including ${targetServicePreview.songCount} linked ${targetServicePreview.songCount === 1 ? 'song' : 'songs'})`
                                : ''}{' '}
                              on this service. This cannot be undone.
                            </p>
                          )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-3 text-xs">
                            <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 md:min-h-9">
                              <input
                                type="radio"
                                name={`apply-mode-${tpl.id}`}
                                checked={applyMode === 'append'}
                                onChange={() => {
                                  setApplyMode('append');
                                  setConfirmReplaceApply(false);
                                }}
                              />
                              <span>Append</span>
                            </label>
                            <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 md:min-h-9">
                              <input
                                type="radio"
                                name={`apply-mode-${tpl.id}`}
                                checked={applyMode === 'replace'}
                                onChange={() => {
                                  setApplyMode('replace');
                                  setConfirmReplaceApply(false);
                                }}
                              />
                              <span>Replace</span>
                            </label>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {confirmReplaceApply ? (
                              <>
                                <button
                                  ref={cancelReplaceApplyRef}
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmReplaceApply(false)}
                                  className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 text-xs font-medium hover:bg-[var(--tacc-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-8"
                                >
                                  Keep Existing
                                </button>
                                <button
                                  type="button"
                                  disabled={busy || !selectedServiceId}
                                  onClick={() => void handleApplyTemplate(tpl)}
                                  className="inline-flex min-h-11 items-center rounded-lg bg-[#B91C1C] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#991B1B] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-8"
                                >
                                  {applyingId === tpl.id
                                    ? 'Replacing...'
                                    : 'Confirm Replace'}
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setApplyOpenId(null);
                                    setConfirmReplaceApply(false);
                                  }}
                                  className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-3 text-xs font-medium hover:bg-[var(--tacc-surface)] md:min-h-8"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={busy || !selectedServiceId}
                                  onClick={() => {
                                    const hasExisting =
                                      targetServicePreview?.serviceId ===
                                        selectedServiceId &&
                                      !targetServicePreview.loading &&
                                      targetServicePreview.itemCount > 0;
                                    if (applyMode === 'replace' && hasExisting) {
                                      setConfirmReplaceApply(true);
                                      return;
                                    }
                                    void handleApplyTemplate(tpl);
                                  }}
                                  className={`inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:min-h-8 ${
                                    applyMode === 'replace'
                                      ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                                      : 'bg-[#F15A24] text-[#121214] hover:bg-[#FBB03B]'
                                  }`}
                                >
                                  {applyingId === tpl.id
                                    ? 'Applying...'
                                    : applyMode === 'replace'
                                      ? 'Replace Service Flow'
                                      : 'Apply Template'}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {(canApply || canCreate || canDelete) && (
                  <div className="mt-auto border-t border-[var(--tacc-border)]/70 pt-3">
                    {isConfirmingDelete ? (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="text-xs font-medium text-[var(--tacc-danger-text)]">
                          Delete &ldquo;{tpl.name}&rdquo; ({tpl.items.length}{' '}
                          {tpl.items.length === 1 ? 'step' : 'steps'})?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            ref={cancelDeleteRef}
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-3 text-xs font-medium hover:bg-[var(--tacc-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleDelete(tpl)}
                            className="inline-flex min-h-11 items-center rounded-lg bg-[#B91C1C] px-3 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9"
                          >
                            {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {canApply ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void openApplyPicker(tpl.id)}
                            className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24]/15 px-3 text-xs font-semibold text-[#9E2F0A] transition-colors hover:bg-[#F15A24]/25 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9 dark:text-[#FF9870]"
                          >
                            Apply to Service
                          </button>
                        ) : (
                          <span />
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {canCreate && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openEditBuilder(tpl)}
                                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-3 text-xs font-medium transition-colors hover:bg-[var(--tacc-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDuplicateTemplate(tpl)}
                                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-3 text-xs font-medium transition-colors hover:bg-[var(--tacc-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9"
                              >
                                {duplicatingId === tpl.id
                                  ? 'Duplicating...'
                                  : 'Duplicate'}
                              </button>
                            </>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteId(tpl.id)}
                              className="inline-flex min-h-11 items-center rounded-lg border border-red-600/40 px-3 text-xs font-semibold text-[var(--tacc-danger-text)] transition-colors hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Slide-Over Flow Builder Drawer */}
      {canCreate && builderOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60"
          onClick={requestCloseBuilder}
          role="dialog"
          aria-modal="true"
          aria-labelledby="template-builder-title"
        >
          <form
            ref={formRef}
            noValidate
            onSubmit={(e) => void handleSubmit(e)}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-2xl flex-col border-l border-[var(--tacc-border)] bg-[var(--tacc-surface)] shadow-2xl"
          >
            {/* Sticky Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--tacc-border)] px-5 py-4">
              <div className="min-w-0">
                <h2 id="template-builder-title" className="text-lg font-bold">
                  {editingTemplateId
                    ? 'Edit Service Template'
                    : 'New Service Template'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--tacc-text-muted)]">
                  Press <kbd className="rounded bg-[var(--tacc-surface-muted)] px-1 py-0.5 font-mono">Esc</kbd> to close or{' '}
                  <kbd className="rounded bg-[var(--tacc-surface-muted)] px-1 py-0.5 font-mono">Ctrl+S</kbd> to save.
                </p>
              </div>
              <button
                type="button"
                onClick={requestCloseBuilder}
                aria-label="Close template builder"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--tacc-text-muted)] transition-colors hover:bg-[var(--tacc-surface-muted)] hover:text-[var(--tacc-text)] md:h-9 md:w-9"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Dirty discard banner */}
            {confirmDiscard && (
              <div
                role="alert"
                className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#FBB03B]/40 bg-[#FBB03B]/15 px-5 py-3 text-xs"
              >
                <span className="font-semibold text-[var(--tacc-amber-text)]">
                  Discard unsaved changes to this template?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDiscard(false)}
                    className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 font-medium text-[var(--tacc-text)] md:min-h-8"
                  >
                    Keep Editing
                  </button>
                  <button
                    type="button"
                    onClick={closeBuilderImmediately}
                    className="inline-flex min-h-11 items-center rounded-lg bg-[#B91C1C] px-3 font-semibold text-white hover:bg-[#991B1B] md:min-h-8"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}

            {/* Scrollable Body */}
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
              {restoredNotice && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FBB03B]/15 px-3 py-2 text-xs text-[var(--tacc-amber-text)]"
                >
                  <span>Restored your unsaved draft from this session.</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearDraftStorage(editingTemplateId);
                      const base = JSON.parse(
                        baselineSnapshot,
                      ) as BuilderSnapshot;
                      setName(base.name);
                      setDescription(base.description);
                      setDefaultStart(base.defaultStart);
                      setDraftItems(
                        base.items.map((item) => ({
                          ...item,
                          key: nextDraftKey(),
                          showCues: false,
                        })),
                      );
                      setRestoredNotice(false);
                    }}
                    className="font-semibold underline"
                  >
                    Reset draft
                  </button>
                </div>
              )}

              {drawerError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-600/40 bg-red-500/10 px-3.5 py-2.5 text-sm font-medium text-[var(--tacc-danger-text)]"
                >
                  {drawerError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <label
                    htmlFor="tpl-name-input"
                    className="text-xs font-semibold text-[var(--tacc-text-muted)]"
                  >
                    Template Name
                  </label>
                  <input
                    ref={nameInputRef}
                    id="tpl-name-input"
                    maxLength={100}
                    aria-invalid={Boolean(fieldErrors.name)}
                    aria-describedby={
                      fieldErrors.name ? 'tpl-name-error' : undefined
                    }
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (fieldErrors.name) {
                        setFieldErrors((prev) => ({ ...prev, name: undefined }));
                      }
                    }}
                    placeholder="e.g. Easter Special Service"
                    className={`h-11 w-full rounded-lg border bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm ${
                      fieldErrors.name
                        ? 'border-red-600 dark:border-red-400'
                        : 'border-[var(--tacc-border)]'
                    }`}
                  />
                  {fieldErrors.name && (
                    <span
                      id="tpl-name-error"
                      className="text-xs font-medium text-[var(--tacc-danger-text)]"
                    >
                      {fieldErrors.name}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="tpl-start-input"
                    className="text-xs font-semibold text-[var(--tacc-text-muted)]"
                  >
                    Default Start
                  </label>
                  <input
                    id="tpl-start-input"
                    type="time"
                    value={defaultStart}
                    onChange={(e) => setDefaultStart(e.target.value)}
                    className="h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base tabular-nums md:h-9 md:text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="tpl-desc-input"
                  className="text-xs font-semibold text-[var(--tacc-text-muted)]"
                >
                  Description (optional)
                </label>
                <input
                  id="tpl-desc-input"
                  maxLength={300}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short summary of when to use this template"
                  className="h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
                />
              </div>

              {/* Flow Preview Summary + Expand All */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--tacc-surface-muted)]/70 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[var(--tacc-text)]">
                    {draftItems.length}{' '}
                    {draftItems.length === 1 ? 'step' : 'steps'}
                  </span>
                  <span className="text-[var(--tacc-text-muted)]">
                    Total:{' '}
                    <strong className="font-mono text-[#8A4A00] tabular-nums dark:text-[#FFD175]">
                      {formatDurationLabel(draftTimeline.totalDurationSeconds)}
                    </strong>
                  </span>
                  <span className="text-[var(--tacc-text-muted)]">
                    Est. End:{' '}
                    <strong className="font-mono text-[var(--tacc-text)] tabular-nums">
                      {draftTimeline.estimatedEndTime}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={toggleAllCues}
                  className="inline-flex min-h-11 items-center rounded px-2 text-xs font-semibold text-[var(--tacc-accent-text)] hover:bg-[var(--tacc-surface)] md:min-h-8"
                >
                  {allCuesExpanded ? 'Collapse all cues' : 'Expand all cues'}
                </button>
              </div>

              {/* Flat Step List (zero nested bordered boxes) */}
              <div className="divide-y divide-[var(--tacc-border)] border-y border-[var(--tacc-border)]">
                {draftItems.map((item, idx) => {
                  const filledCues = countFilledCues(item);
                  const startAt =
                    draftTimeline.itemStartTimes[idx] ?? defaultStart ?? '09:00';
                  const stepErr = fieldErrors.steps[item.key];
                  const isHeader = item.itemType === 'header';

                  return (
                    <div
                      key={item.key}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e: DragEvent<HTMLDivElement>) =>
                        e.preventDefault()
                      }
                      onDrop={() => handleDropStep(idx)}
                      onDragEnd={() => setDragIndex(null)}
                      className={`flex flex-col gap-3 py-4 transition-opacity ${
                        dragIndex === idx ? 'opacity-50' : ''
                      }`}
                    >
                      {/* Row 1: Timestamp + Type + Title */}
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            title="Drag to reorder"
                            aria-hidden="true"
                            className="hidden cursor-grab text-[var(--tacc-text-muted)] sm:inline-flex"
                          >
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="currentColor"
                            >
                              <circle cx="9" cy="6" r="1.75" />
                              <circle cx="15" cy="6" r="1.75" />
                              <circle cx="9" cy="12" r="1.75" />
                              <circle cx="15" cy="12" r="1.75" />
                              <circle cx="9" cy="18" r="1.75" />
                              <circle cx="15" cy="18" r="1.75" />
                            </svg>
                          </span>
                          <span className="inline-flex h-11 w-14 shrink-0 items-center justify-center rounded-lg bg-[var(--tacc-surface-muted)] font-mono text-xs font-semibold text-[#8A4A00] tabular-nums md:h-9 dark:text-[#FFD175]">
                            {startAt}
                          </span>
                          <select
                            aria-label={`Step ${idx + 1} type`}
                            value={item.itemType}
                            onChange={(e) =>
                              changeDraftItemType(
                                item.key,
                                e.target.value as RunItemType,
                              )
                            }
                            className="h-11 w-[116px] shrink-0 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2.5 text-base font-medium md:h-9 md:text-sm"
                          >
                            <option value="song">Song</option>
                            <option value="segment">Segment</option>
                            <option value="header">Header</option>
                          </select>
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <input
                            id={`tpl-step-title-${item.key}`}
                            maxLength={120}
                            aria-label={`Step ${idx + 1} title`}
                            aria-invalid={Boolean(stepErr)}
                            aria-describedby={
                              stepErr ? `tpl-step-err-${item.key}` : undefined
                            }
                            value={item.title}
                            onChange={(e) =>
                              updateDraftItem(item.key, {
                                title: e.target.value,
                              })
                            }
                            placeholder={
                              isHeader
                                ? 'Header title (e.g. Praise & Worship)'
                                : item.itemType === 'song'
                                  ? 'Song slot title (e.g. Opening Praise)'
                                  : 'Segment title (e.g. Sermon / Word)'
                            }
                            className={`h-11 w-full rounded-lg border bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm ${
                              stepErr
                                ? 'border-red-600 dark:border-red-400'
                                : 'border-[var(--tacc-border)]'
                            }`}
                          />
                          {stepErr && (
                            <span
                              id={`tpl-step-err-${item.key}`}
                              className="text-xs font-medium text-[var(--tacc-danger-text)]"
                            >
                              {stepErr}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Row 2: Duration (non-headers) + Assignee + Step Actions */}
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          {!isHeader && (
                            <label className="flex shrink-0 items-center gap-1.5 text-xs text-[var(--tacc-text-muted)]">
                              <input
                                type="number"
                                min={0}
                                max={240}
                                step={1}
                                aria-label={`Step ${idx + 1} duration minutes`}
                                value={item.durationMinutes}
                                onChange={(e) =>
                                  updateDraftItem(item.key, {
                                    durationMinutes: e.target.value,
                                  })
                                }
                                className="h-11 w-16 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 text-center font-mono text-base text-[var(--tacc-text)] tabular-nums md:h-9 md:text-sm"
                              />
                              <span>min</span>
                            </label>
                          )}

                          {!isHeader && (
                            <input
                              maxLength={64}
                              aria-label={`Step ${idx + 1} assignee`}
                              value={item.assigneeLabel}
                              onChange={(e) =>
                                updateDraftItem(item.key, {
                                  assigneeLabel: e.target.value,
                                })
                              }
                              placeholder="Assignee (optional)"
                              className="h-11 min-w-[120px] flex-1 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2.5 text-base md:h-9 md:text-sm"
                            />
                          )}

                          <button
                            type="button"
                            aria-expanded={item.showCues}
                            aria-controls={`step-cues-${item.key}`}
                            onClick={() =>
                              updateDraftItem(item.key, {
                                showCues: !item.showCues,
                              })
                            }
                            className={`inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-semibold transition-colors md:min-h-9 ${
                              item.showCues || filledCues > 0
                                ? 'bg-[#FBB03B]/20 text-[#8A4A00] dark:text-[#FFD175]'
                                : 'border border-[var(--tacc-border)] text-[var(--tacc-text-muted)] hover:bg-[var(--tacc-surface-muted)] hover:text-[var(--tacc-text)]'
                            }`}
                          >
                            {item.showCues ? 'Hide Cues' : 'Cues'}
                            {filledCues > 0 ? ` (${filledCues})` : ''}
                          </button>
                        </div>

                        <div className="flex shrink-0 items-center justify-end gap-1 sm:justify-start">
                          <button
                            type="button"
                            onClick={() => duplicateDraftItem(idx)}
                            aria-label={`Duplicate step ${idx + 1}`}
                            title="Duplicate step"
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--tacc-border)] text-[var(--tacc-text-muted)] hover:bg-[var(--tacc-surface-muted)] hover:text-[var(--tacc-text)] md:h-9 md:w-9"
                          >
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.75"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <rect x="9" y="9" width="13" height="13" rx="2" />
                              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveDraftItem(idx, -1)}
                            aria-label={`Move step ${idx + 1} up`}
                            title="Move up"
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--tacc-border)] text-[var(--tacc-text-muted)] hover:bg-[var(--tacc-surface-muted)] hover:text-[var(--tacc-text)] disabled:cursor-not-allowed disabled:opacity-40 md:h-9 md:w-9"
                          >
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="m18 15-6-6-6 6" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            disabled={idx === draftItems.length - 1}
                            onClick={() => moveDraftItem(idx, 1)}
                            aria-label={`Move step ${idx + 1} down`}
                            title="Move down"
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--tacc-border)] text-[var(--tacc-text-muted)] hover:bg-[var(--tacc-surface-muted)] hover:text-[var(--tacc-text)] disabled:cursor-not-allowed disabled:opacity-40 md:h-9 md:w-9"
                          >
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="m6 9 6 6 6-6" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            disabled={draftItems.length <= 1}
                            onClick={() => removeDraftItem(item.key)}
                            aria-label={`Remove step ${idx + 1}`}
                            title="Remove step"
                            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-red-600/40 text-[var(--tacc-danger-text)] hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40 md:h-9 md:w-9"
                          >
                            <svg
                              width="15"
                              height="15"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.75"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M3 6h18M8 6V4h8v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                            </svg>
                          </button>
                        </div>
                      </div>

                      {/* Expanded Team Cues (flat muted inset, no nested border) */}
                      {item.showCues && (
                        <div
                          id={`step-cues-${item.key}`}
                          className="grid gap-3 rounded-lg bg-[var(--tacc-surface-muted)]/60 p-3 sm:grid-cols-2"
                        >
                          {CUE_META.map((cue) => {
                            const allowed = cuePermissionMap[cue.field];
                            return (
                              <label
                                key={cue.field}
                                className="flex flex-col gap-1"
                              >
                                <span
                                  className={`text-xs font-semibold ${cue.labelClass}`}
                                >
                                  {cue.label} Cue
                                  {!allowed ? ` · ${cue.owner}` : ''}
                                </span>
                                <input
                                  maxLength={240}
                                  disabled={!allowed}
                                  value={item[cue.field]}
                                  onChange={(e) =>
                                    updateDraftItem(item.key, {
                                      [cue.field]: e.target.value,
                                    })
                                  }
                                  placeholder={
                                    allowed ? cue.placeholder : cue.owner
                                  }
                                  className="h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-2.5 text-base disabled:cursor-not-allowed disabled:opacity-60 md:h-9 md:text-sm"
                                />
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Dedicated neutral step-add toolbar */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-xs font-medium text-[var(--tacc-text-muted)]">
                  Add step:
                </span>
                <button
                  type="button"
                  onClick={() => addDraftItem('song')}
                  className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/50 px-3 text-xs font-semibold text-[var(--tacc-text)] hover:bg-[var(--tacc-surface-muted)] md:min-h-9"
                >
                  + Song
                </button>
                <button
                  type="button"
                  onClick={() => addDraftItem('segment')}
                  className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/50 px-3 text-xs font-semibold text-[var(--tacc-text)] hover:bg-[var(--tacc-surface-muted)] md:min-h-9"
                >
                  + Segment
                </button>
                <button
                  type="button"
                  onClick={() => addDraftItem('header')}
                  className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/50 px-3 text-xs font-semibold text-[var(--tacc-text)] hover:bg-[var(--tacc-surface-muted)] md:min-h-9"
                >
                  + Header
                </button>
              </div>
            </div>

            {/* Sticky Footer: Single Cancel + Primary Save */}
            <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={requestCloseBuilder}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 text-sm font-medium hover:bg-[var(--tacc-surface-muted)] md:min-h-10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-5 text-sm font-semibold text-[#121214] transition-colors hover:bg-[#FBB03B] disabled:cursor-not-allowed disabled:opacity-60 md:min-h-10"
              >
                {busy
                  ? 'Saving...'
                  : editingTemplateId
                    ? 'Save Changes'
                    : 'Create Template'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
