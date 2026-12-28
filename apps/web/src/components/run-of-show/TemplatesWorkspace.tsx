'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  can,
  computeTimelineTimestamps,
  formatDurationLabel,
  templateDetailResponseSchema,
  templatesListResponseSchema,
  type RunItemType,
  type ServiceTemplate,
  type TemplateItemInput,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';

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

const ITEM_TYPE_LABELS: Record<RunItemType, string> = {
  song: 'Song',
  segment: 'Segment',
  header: 'Header',
};

const ITEM_TYPE_BADGE_CLASSES: Record<RunItemType, string> = {
  song: 'border-[#F15A24]/40 bg-[#F15A24]/15 text-[#F15A24]',
  segment: 'border-sky-500/40 bg-sky-500/15 text-sky-400',
  header: 'border-[#FBB03B]/40 bg-[#FBB03B]/15 text-[#FBB03B]',
};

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
    assigneeLabel:
      itemType === 'song'
        ? 'Worship Leader'
        : itemType === 'header'
          ? ''
          : '',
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
      showCues: countFilledCues(item) > 0,
    };
  });
}

export function TemplatesWorkspace() {
  const { actor, me } = useApp();
  const canCreate = actor ? can(actor, 'template:create_edit') : false;
  const canDelete = actor ? can(actor, 'template:delete') : false;
  const canCueMusic = actor ? can(actor, 'run_of_show:cue_music') : false;
  const canCueTech = actor ? can(actor, 'run_of_show:cue_tech') : false;
  const canCuePresentor = actor
    ? can(actor, 'run_of_show:cue_presentor')
    : false;
  const canCueUsher = actor ? can(actor, 'run_of_show:cue_usher') : false;

  const builderRef = useRef<HTMLFormElement | null>(null);

  const [templates, setTemplates] = useState<ServiceTemplate[]>([]);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(
    null,
  );
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [defaultStart, setDefaultStart] = useState('09:00');
  const [draftItems, setDraftItems] = useState<DraftTemplateItem[]>([]);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadTemplates = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    const res = await fetch('/api/v1/templates', { cache: 'no-store' });
    if (res.ok) {
      setTemplates(templatesListResponseSchema.parse(await res.json()).data);
    }
  }, [actor]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates, me?.profile.id, me?.profile.role]);

  function scrollToBuilder() {
    requestAnimationFrame(() => {
      builderRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }

  function openNewBuilder() {
    setEditingTemplateId(null);
    setName('');
    setDescription('');
    setDefaultStart('09:00');
    setDraftItems([
      {
        ...createDraftItem('song'),
        title: 'Opening Worship',
      },
    ]);
    setNotice(null);
    setBuilderOpen(true);
    scrollToBuilder();
  }

  function openEditBuilder(tpl: ServiceTemplate) {
    setEditingTemplateId(tpl.id);
    setName(tpl.name);
    setDescription(tpl.description ?? '');
    setDefaultStart(tpl.defaultStart ? tpl.defaultStart.slice(0, 5) : '09:00');
    setDraftItems(draftFromTemplate(tpl));
    setNotice(null);
    setBuilderOpen(true);
    scrollToBuilder();
  }

  function openDuplicateBuilder(tpl: ServiceTemplate) {
    setEditingTemplateId(null);
    setName(`${tpl.name} (Copy)`);
    setDescription(tpl.description ?? '');
    setDefaultStart(tpl.defaultStart ? tpl.defaultStart.slice(0, 5) : '09:00');
    setDraftItems(draftFromTemplate(tpl));
    setNotice(null);
    setBuilderOpen(true);
    scrollToBuilder();
  }

  function closeBuilder() {
    setBuilderOpen(false);
    setEditingTemplateId(null);
    setName('');
    setDescription('');
    setDefaultStart('09:00');
    setDraftItems([]);
  }

  function updateDraftItem(
    key: string,
    patch: Partial<DraftTemplateItem>,
  ) {
    setDraftItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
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

  function removeDraftItem(key: string) {
    setDraftItems((prev) =>
      prev.length <= 1 ? prev : prev.filter((item) => item.key !== key),
    );
  }

  const draftTimeline = computeTimelineTimestamps(
    defaultStart || '09:00',
    draftItems.map((item) => ({
      itemType: item.itemType,
      durationSeconds: toDurationSeconds(item.durationMinutes),
    })),
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setNotice({
        type: 'error',
        text: 'Template name must be at least 2 characters.',
      });
      return;
    }

    if (draftItems.length === 0) {
      setNotice({
        type: 'error',
        text: 'Add at least one flow step to the template.',
      });
      return;
    }

    for (let i = 0; i < draftItems.length; i += 1) {
      const step = draftItems[i];
      if (!step || step.title.trim().length < 2) {
        setNotice({
          type: 'error',
          text: `Step ${i + 1} needs a title of at least 2 characters.`,
        });
        return;
      }
    }

    const itemsPayload: TemplateItemInput[] = draftItems.map((item) => ({
      itemType: item.itemType,
      title: item.title.trim(),
      durationSeconds: toDurationSeconds(item.durationMinutes),
      assigneeLabel: normalizeOptional(item.assigneeLabel),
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
          name: trimmedName,
          description: normalizeOptional(description),
          defaultStart: defaultStart || null,
          items: itemsPayload,
        }),
      });
      const json: unknown = await res.json();
      if (!res.ok) {
        const errBody = json as { error?: { message?: string } };
        setNotice({
          type: 'error',
          text:
            errBody.error?.message ??
            (isEditing
              ? 'Could not update template.'
              : 'Could not create template.'),
        });
        return;
      }

      templateDetailResponseSchema.parse(json);
      closeBuilder();
      setNotice({
        type: 'success',
        text: isEditing
          ? 'Service template updated.'
          : 'Service template created.',
      });
      await loadTemplates();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/templates/${id}`, { method: 'DELETE' });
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
      if (editingTemplateId === id) {
        closeBuilder();
      }
      setNotice({ type: 'success', text: 'Template deleted.' });
      await loadTemplates();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
            Run-of-Show Templates
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Service Templates
          </h1>
          <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
            Build reusable multi-step flows with default durations, assignees,
            and per-team cues that can be applied to any service in one click.
          </p>
        </div>

        {canCreate && !builderOpen && (
          <button
            type="button"
            onClick={openNewBuilder}
            className="shrink-0 rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
          >
            + New Template
          </button>
        )}
      </header>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
              : 'border-[#E52521]/40 bg-[#E52521]/10 text-[#E52521]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {canCreate && builderOpen && (
        <form
          ref={builderRef}
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col gap-4 rounded-xl border border-[#F15A24]/40 bg-[var(--tacc-surface)] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--tacc-border)] pb-3">
            <div>
              <h2 className="text-lg font-bold">
                {editingTemplateId ? 'Edit Service Template' : 'New Service Template'}
              </h2>
              <p className="text-xs text-[var(--tacc-text-muted)]">
                Add songs, segments, or section headers, reorder steps, and set
                optional per-team cues.
              </p>
            </div>
            <button
              type="button"
              onClick={closeBuilder}
              className="rounded-lg border border-[var(--tacc-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--tacc-surface-muted)]"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-xs font-medium text-[var(--tacc-text-muted)]">
                Template Name
              </span>
              <input
                required
                minLength={2}
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Easter Special Service"
                className="w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-[var(--tacc-text-muted)]">
                Default Start
              </span>
              <input
                type="time"
                value={defaultStart}
                onChange={(e) => setDefaultStart(e.target.value)}
                className="w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-[var(--tacc-text-muted)]">
              Description (optional)
            </span>
            <input
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of when to use this template"
              className="w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-3.5 py-2 text-xs">
            <span className="font-semibold text-[var(--tacc-text)]">
              Flow Preview ({draftItems.length}{' '}
              {draftItems.length === 1 ? 'step' : 'steps'})
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[var(--tacc-text-muted)]">
              <span>
                Total:{' '}
                <strong className="font-mono text-[#FBB03B]">
                  {formatDurationLabel(draftTimeline.totalDurationSeconds)}
                </strong>
              </span>
              <span>
                Est. End:{' '}
                <strong className="font-mono text-[var(--tacc-text)]">
                  {draftTimeline.estimatedEndTime}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {draftItems.map((item, idx) => {
              const filledCues = countFilledCues(item);
              const startAt =
                draftTimeline.itemStartTimes[idx] ?? defaultStart ?? '09:00';
              return (
                <div
                  key={item.key}
                  className="flex flex-col gap-2.5 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/40 p-3"
                >
                  <div className="grid gap-2 md:grid-cols-12 md:items-center">
                    <div className="flex items-center gap-2 md:col-span-3">
                      <span className="w-12 shrink-0 rounded bg-[var(--tacc-surface)] px-1.5 py-1 text-center font-mono text-[11px] text-[#FBB03B]">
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
                        className="w-full min-w-0 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-2 py-1.5 text-xs font-medium"
                      >
                        <option value="song">Song</option>
                        <option value="segment">Segment</option>
                        <option value="header">Section Header</option>
                      </select>
                    </div>

                    <div className="md:col-span-4">
                      <input
                        required
                        minLength={2}
                        maxLength={120}
                        aria-label={`Step ${idx + 1} title`}
                        value={item.title}
                        onChange={(e) =>
                          updateDraftItem(item.key, { title: e.target.value })
                        }
                        placeholder={
                          item.itemType === 'header'
                            ? 'Section title (e.g. Praise & Worship)'
                            : item.itemType === 'song'
                              ? 'Song slot title (e.g. Opening Praise)'
                              : 'Segment title (e.g. Sermon / Word)'
                        }
                        className="w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-2.5 py-1.5 text-sm"
                      />
                    </div>

                    <div className="flex items-center gap-2 md:col-span-5">
                      <label className="flex shrink-0 items-center gap-1 text-[11px] text-[var(--tacc-text-muted)]">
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
                          className="w-16 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-2 py-1.5 text-center font-mono text-xs text-[var(--tacc-text)]"
                        />
                        <span>min</span>
                      </label>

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
                        className="min-w-0 flex-1 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tacc-border)]/60 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateDraftItem(item.key, {
                          showCues: !item.showCues,
                        })
                      }
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        item.showCues || filledCues > 0
                          ? 'border-[#FBB03B]/40 bg-[#FBB03B]/10 text-[#FBB03B]'
                          : 'border-[var(--tacc-border)] text-[var(--tacc-text-muted)] hover:bg-[var(--tacc-surface)]'
                      }`}
                    >
                      {item.showCues ? 'Hide Cues' : 'Team Cues'}
                      {filledCues > 0 ? ` (${filledCues})` : ''}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveDraftItem(idx, -1)}
                        aria-label={`Move step ${idx + 1} up`}
                        title="Move up"
                        className="rounded border border-[var(--tacc-border)] px-2 py-1 text-xs disabled:opacity-40 hover:bg-[var(--tacc-surface)]"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftItems.length - 1}
                        onClick={() => moveDraftItem(idx, 1)}
                        aria-label={`Move step ${idx + 1} down`}
                        title="Move down"
                        className="rounded border border-[var(--tacc-border)] px-2 py-1 text-xs disabled:opacity-40 hover:bg-[var(--tacc-surface)]"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        disabled={draftItems.length <= 1}
                        onClick={() => removeDraftItem(item.key)}
                        aria-label={`Remove step ${idx + 1}`}
                        className="rounded border border-[#E52521]/40 px-2.5 py-1 text-[11px] font-medium text-[#E52521] disabled:opacity-40 hover:bg-[#E52521]/10"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  {item.showCues && (
                    <div className="grid gap-2 rounded-lg border border-[var(--tacc-border)]/70 bg-[var(--tacc-surface)] p-2.5 sm:grid-cols-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-[#F15A24]">
                          Music Cue{!canCueMusic ? ' (Read-only)' : ''}
                        </span>
                        <input
                          maxLength={240}
                          disabled={!canCueMusic}
                          value={item.cueMusic}
                          onChange={(e) =>
                            updateDraftItem(item.key, {
                              cueMusic: e.target.value,
                            })
                          }
                          placeholder={
                            canCueMusic
                              ? 'e.g. Keys pad in G, build drums on Chorus 2'
                              : 'Music Lead / Admin only'
                          }
                          className="w-full rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-sky-400">
                          Tech Cue{!canCueTech ? ' (Read-only)' : ''}
                        </span>
                        <input
                          maxLength={240}
                          disabled={!canCueTech}
                          value={item.cueTech}
                          onChange={(e) =>
                            updateDraftItem(item.key, {
                              cueTech: e.target.value,
                            })
                          }
                          placeholder={
                            canCueTech
                              ? 'e.g. Warm stage wash, unmute WL mic'
                              : 'Production Lead / Admin only'
                          }
                          className="w-full rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-violet-400">
                          Presentor Cue{!canCuePresentor ? ' (Read-only)' : ''}
                        </span>
                        <input
                          maxLength={240}
                          disabled={!canCuePresentor}
                          value={item.cuePresentor}
                          onChange={(e) =>
                            updateDraftItem(item.key, {
                              cuePresentor: e.target.value,
                            })
                          }
                          placeholder={
                            canCuePresentor
                              ? 'e.g. Lower thirds + lyrics slide'
                              : 'Production Lead / Admin only'
                          }
                          className="w-full rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-emerald-400">
                          Usher Cue{!canCueUsher ? ' (Read-only)' : ''}
                        </span>
                        <input
                          maxLength={240}
                          disabled={!canCueUsher}
                          value={item.cueUsher}
                          onChange={(e) =>
                            updateDraftItem(item.key, {
                              cueUsher: e.target.value,
                            })
                          }
                          placeholder={
                            canCueUsher
                              ? 'e.g. Close doors / prep offering baskets'
                              : 'Ushering Lead / Admin only'
                          }
                          className="w-full rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--tacc-border)] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => addDraftItem('song')}
                className="rounded-lg border border-[#F15A24]/40 bg-[#F15A24]/10 px-3 py-1.5 text-xs font-semibold text-[#F15A24] hover:bg-[#F15A24]/20"
              >
                + Add Song
              </button>
              <button
                type="button"
                onClick={() => addDraftItem('segment')}
                className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-400 hover:bg-sky-500/20"
              >
                + Add Segment
              </button>
              <button
                type="button"
                onClick={() => addDraftItem('header')}
                className="rounded-lg border border-[#FBB03B]/40 bg-[#FBB03B]/10 px-3 py-1.5 text-xs font-semibold text-[#FBB03B] hover:bg-[#FBB03B]/20"
              >
                + Add Header
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeBuilder}
                className="rounded-lg border border-[var(--tacc-border)] px-3 py-2 text-xs font-medium hover:bg-[var(--tacc-surface-muted)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] disabled:opacity-60 hover:bg-[#FBB03B]"
              >
                {busy
                  ? 'Saving...'
                  : editingTemplateId
                    ? 'Save Changes'
                    : 'Create Template'}
              </button>
            </div>
          </div>
        </form>
      )}

      {templates.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center text-sm text-[var(--tacc-text-muted)]">
          No service templates yet.
          {canCreate ? ' Click “+ New Template” to build your first flow.' : ''}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {templates.map((tpl) => {
            const timeline = computeTimelineTimestamps(
              tpl.defaultStart ?? '09:00',
              tpl.items.map((item) => ({
                itemType: item.itemType,
                durationSeconds: item.durationSeconds,
              })),
            );
            return (
              <section
                key={tpl.id}
                className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-bold">{tpl.name}</h2>
                    {tpl.description && (
                      <p className="mt-0.5 text-xs text-[var(--tacc-text-muted)]">
                        {tpl.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {tpl.defaultStart && (
                      <span className="rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--tacc-text-muted)]">
                        {tpl.defaultStart.slice(0, 5)}
                      </span>
                    )}
                    <span className="rounded bg-[#FBB03B]/15 px-2 py-0.5 text-[11px] font-semibold text-[#FBB03B]">
                      {formatDurationLabel(tpl.totalDurationSeconds)}
                    </span>
                  </div>
                </div>

                <ul className="flex flex-col gap-1.5 text-xs">
                  {tpl.items.map((item, idx) => {
                    const startAt = timeline.itemStartTimes[idx] ?? '';
                    const cueTags = [
                      item.cueMusic
                        ? { label: 'M', title: `Music: ${item.cueMusic}`, cls: 'text-[#F15A24] border-[#F15A24]/40 bg-[#F15A24]/10' }
                        : null,
                      item.cueTech
                        ? { label: 'T', title: `Tech: ${item.cueTech}`, cls: 'text-sky-400 border-sky-500/40 bg-sky-500/10' }
                        : null,
                      item.cuePresentor
                        ? { label: 'P', title: `Presentor: ${item.cuePresentor}`, cls: 'text-violet-400 border-violet-500/40 bg-violet-500/10' }
                        : null,
                      item.cueUsher
                        ? { label: 'U', title: `Usher: ${item.cueUsher}`, cls: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10' }
                        : null,
                    ].filter((c) => c !== null);

                    return (
                      <li
                        key={item.id}
                        className="flex flex-col gap-1 rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-2.5 py-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {tpl.defaultStart && (
                              <span className="shrink-0 font-mono text-[10px] text-[var(--tacc-text-muted)]">
                                {startAt}
                              </span>
                            )}
                            <span
                              className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-semibold uppercase ${ITEM_TYPE_BADGE_CLASSES[item.itemType]}`}
                            >
                              {ITEM_TYPE_LABELS[item.itemType]}
                            </span>
                            <span className="truncate font-medium">
                              {item.title}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] text-[var(--tacc-text-muted)]">
                            {formatDurationLabel(item.durationSeconds)}
                          </span>
                        </div>

                        {(item.assigneeLabel || cueTags.length > 0) && (
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-[10px] text-[var(--tacc-text-muted)]">
                              {item.assigneeLabel ?? ''}
                            </span>
                            {cueTags.length > 0 && (
                              <div className="flex items-center gap-1">
                                {cueTags.map((cue) => (
                                  <span
                                    key={cue.label}
                                    title={cue.title}
                                    className={`rounded border px-1 font-mono text-[9px] font-bold ${cue.cls}`}
                                  >
                                    {cue.label}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {(canCreate || canDelete) && (
                  <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-[var(--tacc-border)]/60 pt-2.5">
                    {canCreate && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEditBuilder(tpl)}
                          className="rounded-lg border border-[var(--tacc-border)] px-3 py-1 text-xs font-medium hover:bg-[var(--tacc-surface-muted)]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openDuplicateBuilder(tpl)}
                          className="rounded-lg border border-[var(--tacc-border)] px-3 py-1 text-xs font-medium hover:bg-[var(--tacc-surface-muted)]"
                        >
                          Duplicate
                        </button>
                      </>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(tpl.id)}
                        className="rounded-lg border border-[#E52521]/40 px-3 py-1 text-xs font-medium text-[#E52521] hover:bg-[#E52521]/10"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
