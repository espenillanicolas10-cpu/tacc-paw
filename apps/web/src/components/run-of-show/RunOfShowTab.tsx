'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { ALL_KEYS } from '@paw/chord-engine';
import {
  can,
  deleteResourceResponseSchema,
  formatDurationLabel,
  runOfShowItemResponseSchema,
  runOfShowResponseSchema,
  songsListResponseSchema,
  templatesListResponseSchema,
  type RunItemType,
  type RunOfShowData,
  type RunOfShowItem,
  type ServiceTemplate,
  type SongSummary,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { apiFetch } from '@/lib/api/client';
import { loadOfflineSnapshot } from '@/lib/offline/db';
import { useDialogBehavior } from '@/lib/ui/useDialogBehavior';

interface RunOfShowTabProps {
  serviceId: string;
}

export function RunOfShowTab({ serviceId }: RunOfShowTabProps) {
  const { actor, me } = useApp();
  const canEditStructure = actor
    ? can(actor, 'run_of_show:structure_edit')
    : false;
  const canMusic = actor ? can(actor, 'run_of_show:cue_music') : false;
  const canTech = actor ? can(actor, 'run_of_show:cue_tech') : false;
  const canPresentor = actor ? can(actor, 'run_of_show:cue_presentor') : false;
  const canUsher = actor ? can(actor, 'run_of_show:cue_usher') : false;

  const [data, setData] = useState<RunOfShowData | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<ServiceTemplate[]>([]);
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [confirmReplaceApply, setConfirmReplaceApply] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<RunOfShowItem | null>(null);
  const [cueError, setCueError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'offline';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  // Add item form state
  const [itemType, setItemType] = useState<RunItemType>('segment');
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('5');
  const [songId, setSongId] = useState('');
  const [songKeyOverride, setSongKeyOverride] = useState('');
  const [assigneeLabel, setAssigneeLabel] = useState('');

  // Edit cue modal state
  const [cueMusic, setCueMusic] = useState('');
  const [cueTech, setCueTech] = useState('');
  const [cuePresentor, setCuePresentor] = useState('');
  const [cueUsher, setCueUsher] = useState('');

  const addDialogRef = useRef<HTMLFormElement | null>(null);
  const addTitleRef = useRef<HTMLInputElement | null>(null);
  const cueDialogRef = useRef<HTMLDivElement | null>(null);
  const cancelReplaceRef = useRef<HTMLButtonElement | null>(null);

  useDialogBehavior({
    open: showAdd,
    containerRef: addDialogRef,
    initialFocusRef: addTitleRef,
    onEscape: () => {
      setShowAdd(false);
      setAddError(null);
    },
  });

  useDialogBehavior({
    open: Boolean(editingItem),
    containerRef: cueDialogRef,
    onEscape: () => {
      setEditingItem(null);
      setCueError(null);
    },
  });

  useEffect(() => {
    if (confirmReplaceApply) {
      requestAnimationFrame(() => cancelReplaceRef.current?.focus());
    }
  }, [confirmReplaceApply]);

  const loadAll = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!actor || actor.status !== 'active') return;
      if (!options?.silent) {
        setLoadState('loading');
      }
      setLoadError(null);

      const rosRes = await apiFetch(
        `/api/v1/services/${serviceId}/run-of-show`,
        runOfShowResponseSchema,
      );

      if (!rosRes.ok) {
        if (rosRes.networkError) {
          const cached = await loadOfflineSnapshot();
          const cachedRos = cached?.runOfShows.find(
            (r) => r.serviceId === serviceId,
          );
          if (cachedRos) {
            setData(cachedRos);
            setLoadState('ready');
            setNotice({
              type: 'offline',
              text: 'Offline mode — showing cached Run-of-Show.',
            });
            return;
          }
        }
        if (!options?.silent) {
          setLoadError(rosRes.message);
          setLoadState('error');
        } else {
          setNotice({ type: 'error', text: rosRes.message });
        }
        return;
      }

      setData(rosRes.data);
      setLoadState('ready');

      if (canEditStructure) {
        const [tplRes, songsRes] = await Promise.all([
          apiFetch('/api/v1/templates', templatesListResponseSchema),
          apiFetch('/api/v1/songs', songsListResponseSchema),
        ]);
        if (tplRes.ok) {
          setTemplates(tplRes.data);
          setSelectedTemplateId((prev) => prev || tplRes.data[0]?.id || '');
        }
        if (songsRes.ok) {
          setSongs(songsRes.data.items);
        }
      }
    },
    [actor, serviceId, canEditStructure],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll, me?.profile.id, me?.profile.role]);

  async function applyTemplate(mode: 'replace' | 'append') {
    if (!selectedTemplateId) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/services/${serviceId}/apply-template`,
        runOfShowResponseSchema,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ templateId: selectedTemplateId, mode }),
        },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setConfirmReplaceApply(false);
      setData(res.data);
      setNotice({
        type: 'success',
        text: `Template applied (${mode}). Timestamps recalculated.`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function addItem(event: FormEvent) {
    event.preventDefault();
    setAddError(null);
    const linkedSong = songs.find((s) => s.id === songId);
    const effectiveTitle = title.trim() || linkedSong?.title || '';
    if (effectiveTitle.length < 2) {
      setAddError('Title must be at least 2 characters.');
      addTitleRef.current?.focus();
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/services/${serviceId}/run-of-show`,
        runOfShowItemResponseSchema,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            itemType,
            title: effectiveTitle,
            durationSeconds:
              itemType === 'header'
                ? 0
                : Math.max(0, Math.round(Number(durationMinutes) * 60)),
            songId: itemType === 'song' && songId ? songId : null,
            songKeyOverride:
              itemType === 'song' && songKeyOverride ? songKeyOverride : null,
            assigneeLabel: assigneeLabel.trim() || null,
          }),
        },
      );
      if (!res.ok) {
        setAddError(res.message);
        return;
      }
      setTitle('');
      setSongId('');
      setSongKeyOverride('');
      setAssigneeLabel('');
      setShowAdd(false);
      setNotice({ type: 'success', text: `Added "${effectiveTitle}".` });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function moveItem(index: number, delta: -1 | 1) {
    if (!data) return;
    const next = [...data.items];
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= next.length) return;
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(targetIdx, 0, moved);

    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/services/${serviceId}/run-of-show/reorder`,
        runOfShowResponseSchema,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ orderedItemIds: next.map((i) => i.id) }),
        },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setData(res.data);
    } finally {
      setBusy(false);
    }
  }

  async function deleteItem(itemId: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/run-of-show/${itemId}`,
        deleteResourceResponseSchema,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setNotice({ type: 'success', text: 'Removed item from timeline.' });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  function openCueEditor(item: RunOfShowItem) {
    setCueError(null);
    setEditingItem(item);
    setCueMusic(item.cueMusic ?? '');
    setCueTech(item.cueTech ?? '');
    setCuePresentor(item.cuePresentor ?? '');
    setCueUsher(item.cueUsher ?? '');
  }

  async function saveCues() {
    if (!editingItem) return;
    const payload: Record<string, string | null> = {};
    if (canMusic) payload.cueMusic = cueMusic.trim() || null;
    if (canTech) payload.cueTech = cueTech.trim() || null;
    if (canPresentor) payload.cuePresentor = cuePresentor.trim() || null;
    if (canUsher) payload.cueUsher = cueUsher.trim() || null;

    if (Object.keys(payload).length === 0) return;
    setBusy(true);
    setCueError(null);
    try {
      const res = await apiFetch(
        `/api/v1/run-of-show/${editingItem.id}`,
        runOfShowItemResponseSchema,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok) {
        setCueError(res.message);
        return;
      }
      setEditingItem(null);
      setNotice({ type: 'success', text: 'Team cues updated.' });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  const canEditAnyCue = canMusic || canTech || canPresentor || canUsher;

  if (loadState === 'loading') {
    return (
      <div
        aria-label="Loading run-of-show"
        className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
      >
        <div className="h-6 w-56 animate-pulse rounded bg-[var(--tacc-surface-muted)]" />
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-12 w-full animate-pulse rounded-lg bg-[var(--tacc-surface-muted)]"
          />
        ))}
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-xl border border-red-600/40 bg-red-500/10 p-6 text-sm text-[var(--tacc-danger-text)]"
      >
        <p className="font-semibold">
          {loadError ?? 'Unable to load Run-of-Show.'}
        </p>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex min-h-11 items-center rounded-lg border border-current px-4 py-2 text-sm font-semibold hover:bg-red-500/10 md:min-h-9"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/40 dark:text-emerald-300'
              : notice.type === 'offline'
                ? 'border-[#FBB03B]/50 bg-[#FBB03B]/15 text-[var(--tacc-amber-text)]'
                : 'border-red-600/40 bg-red-500/10 text-[var(--tacc-danger-text)]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="inline-flex min-h-11 items-center rounded px-2 text-xs font-medium underline md:min-h-8"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4">
        <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
          <span>
            Start:{' '}
            <strong className="font-mono text-[var(--tacc-amber-text)]">
              {data?.startTime ?? '—'}
            </strong>
          </span>
          <span>
            Est. End:{' '}
            <strong className="font-mono text-[var(--tacc-accent-text)]">
              {data?.estimatedEndTime ?? '—'}
            </strong>
          </span>
          <span>
            Total:{' '}
            <strong>
              {data ? formatDurationLabel(data.totalDurationSeconds) : '—'}
            </strong>
          </span>
        </div>

        {canEditStructure && (
          <div className="flex flex-wrap items-center gap-2">
            {confirmReplaceApply ? (
              <div
                role="alert"
                className="flex flex-wrap items-center gap-2 rounded-lg border border-red-600/40 bg-red-500/10 px-3 py-1.5 text-xs"
              >
                <span className="font-medium text-[var(--tacc-danger-text)]">
                  Replace {data?.items.length ?? 0} existing items?
                </span>
                <button
                  ref={cancelReplaceRef}
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmReplaceApply(false)}
                  className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 text-xs font-medium md:min-h-8"
                >
                  Keep Existing
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void applyTemplate('replace')}
                  className="inline-flex min-h-11 items-center rounded-lg bg-[#B91C1C] px-3 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50 md:min-h-8"
                >
                  {busy ? 'Replacing...' : 'Confirm Replace'}
                </button>
              </div>
            ) : (
              <>
                <select
                  aria-label="Choose service template"
                  value={selectedTemplateId}
                  onChange={(e) => {
                    setSelectedTemplateId(e.target.value);
                    setConfirmReplaceApply(false);
                  }}
                  className="min-h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2.5 text-base md:min-h-9 md:text-xs"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy || !selectedTemplateId}
                  onClick={() => void applyTemplate('append')}
                  className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-3 py-1.5 text-xs font-medium hover:border-[#FBB03B] disabled:opacity-50 md:min-h-9"
                >
                  Append
                </button>
                <button
                  type="button"
                  disabled={busy || !selectedTemplateId}
                  onClick={() => {
                    if ((data?.items.length ?? 0) > 0) {
                      setConfirmReplaceApply(true);
                    } else {
                      void applyTemplate('replace');
                    }
                  }}
                  className="inline-flex min-h-11 items-center rounded-lg border border-red-600/40 px-3 py-1.5 text-xs font-medium text-[var(--tacc-danger-text)] hover:bg-red-500/10 disabled:opacity-50 md:min-h-9"
                >
                  Apply (Replace)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddError(null);
                    setShowAdd(true);
                  }}
                  className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-3 py-1.5 text-xs font-semibold text-[#121214] hover:bg-[#FBB03B] md:min-h-9"
                >
                  + Add Item
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {!data || data.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center text-sm text-[var(--tacc-text-muted)]">
          No run-of-show items yet. Apply a Service Template or add an item to
          begin.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)]">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/70 text-xs font-semibold tracking-wider text-[var(--tacc-text-muted)] uppercase">
              <tr>
                <th className="px-3 py-2.5">Time</th>
                <th className="px-3 py-2.5">Item / Linked Song</th>
                <th className="px-3 py-2.5 text-[#9E2F0A] dark:text-[#FF9870]">
                  Music Cue
                </th>
                <th className="px-3 py-2.5 text-sky-800 dark:text-sky-300">
                  Tech Cue
                </th>
                <th className="px-3 py-2.5 text-violet-800 dark:text-violet-300">
                  Presentor Cue
                </th>
                <th className="px-3 py-2.5 text-emerald-800 dark:text-emerald-300">
                  Usher Cue
                </th>
                {(canEditStructure || canEditAnyCue) && (
                  <th className="px-3 py-2.5 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tacc-border)]">
              {data.items.map((item, idx) => (
                <tr key={item.id} className="align-top">
                  <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums">
                    <div className="font-bold text-[var(--tacc-amber-text)]">
                      {item.startTimestamp}
                    </div>
                    <div className="text-xs text-[var(--tacc-text-muted)]">
                      {formatDurationLabel(item.durationSeconds)}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-[var(--tacc-text)]">
                      {item.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[var(--tacc-surface-muted)] px-1.5 py-0.5 text-xs uppercase">
                        {item.itemType}
                      </span>
                      {item.assigneeLabel && (
                        <span className="text-xs text-[var(--tacc-text-muted)]">
                          {item.assigneeLabel}
                        </span>
                      )}
                      {item.songId && item.effectiveKey && (
                        <Link
                          href={`/songs/${item.songId}?key=${encodeURIComponent(item.effectiveKey)}`}
                          className="rounded bg-[#F15A24]/15 px-1.5 py-0.5 font-mono text-xs font-bold text-[var(--tacc-accent-text)] hover:bg-[#F15A24]/25"
                        >
                          Key {item.effectiveKey} ↗
                        </Link>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-[var(--tacc-text-muted)]">
                    {item.cueMusic ?? '—'}
                  </td>
                  <td className="px-3 py-3 text-[var(--tacc-text-muted)]">
                    {item.cueTech ?? '—'}
                  </td>
                  <td className="px-3 py-3 text-[var(--tacc-text-muted)]">
                    {item.cuePresentor ?? '—'}
                  </td>
                  <td className="px-3 py-3 text-[var(--tacc-text-muted)]">
                    {item.cueUsher ?? '—'}
                  </td>
                  {(canEditStructure || canEditAnyCue) && (
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        {canEditStructure && (
                          <>
                            <button
                              type="button"
                              aria-label={`Move ${item.title} up`}
                              disabled={busy || idx === 0}
                              onClick={() => void moveItem(idx, -1)}
                              className="rounded border border-[var(--tacc-border)] px-2 py-1 disabled:opacity-30"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${item.title} down`}
                              disabled={busy || idx === data.items.length - 1}
                              onClick={() => void moveItem(idx, 1)}
                              className="rounded border border-[var(--tacc-border)] px-2 py-1 disabled:opacity-30"
                            >
                              ↓
                            </button>
                          </>
                        )}
                        {canEditAnyCue && (
                          <button
                            type="button"
                            onClick={() => openCueEditor(item)}
                            className="rounded border border-[#FBB03B]/50 px-2.5 py-1 font-medium text-[var(--tacc-amber-text)]"
                          >
                            Cues
                          </button>
                        )}
                        {canEditStructure && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void deleteItem(item.id)}
                            className="rounded border border-red-600/40 px-2.5 py-1 font-medium text-[var(--tacc-danger-text)] disabled:opacity-50"
                          >
                            Del
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Item Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ros-add-title"
          onClick={() => {
            setShowAdd(false);
            setAddError(null);
          }}
        >
          <form
            ref={addDialogRef}
            noValidate
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void addItem(e)}
            className="w-full max-w-md rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6"
          >
            <h3 id="ros-add-title" className="text-lg font-bold">
              Add Run-of-Show Item
            </h3>

            {addError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-600/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-[var(--tacc-danger-text)]"
              >
                {addError}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-3 text-xs">
              <label className="flex flex-col gap-1 font-medium">
                Type
                <select
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value as RunItemType)}
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
                >
                  <option value="segment">Segment</option>
                  <option value="song">Song</option>
                  <option value="header">Section Header</option>
                </select>
              </label>

              {itemType === 'song' && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="col-span-2 flex flex-col gap-1 font-medium">
                    Link Song
                    <select
                      value={songId}
                      onChange={(e) => {
                        setSongId(e.target.value);
                        const match = songs.find((s) => s.id === e.target.value);
                        if (match && !title) setTitle(match.title);
                      }}
                      className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 text-base md:h-9 md:text-sm"
                    >
                      <option value="">None (custom)</option>
                      {songs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title} ({s.defaultKey})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 font-medium">
                    Key Override
                    <select
                      value={songKeyOverride}
                      onChange={(e) => setSongKeyOverride(e.target.value)}
                      className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 text-base md:h-9 md:text-sm"
                    >
                      <option value="">Default</option>
                      {ALL_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              <label className="flex flex-col gap-1 font-medium">
                Title
                <input
                  ref={addTitleRef}
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (addError) setAddError(null);
                  }}
                  placeholder="e.g., Offering Prayer"
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 font-medium">
                  Duration (mins)
                  <input
                    type="number"
                    min={0}
                    max={240}
                    step={0.5}
                    disabled={itemType === 'header'}
                    value={itemType === 'header' ? '0' : durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base tabular-nums disabled:opacity-50 md:h-9 md:text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1 font-medium">
                  Person / Role
                  <input
                    maxLength={64}
                    value={assigneeLabel}
                    onChange={(e) => setAssigneeLabel(e.target.value)}
                    placeholder="Host / Leader"
                    className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
                  />
                </label>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAdd(false);
                  setAddError(null);
                }}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-xs md:min-h-9"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-xs font-semibold text-[#121214] disabled:opacity-50 md:min-h-9"
              >
                {busy ? 'Adding...' : 'Add to Timeline'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Column-Scoped Cue Editor Modal */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ros-cues-title"
          onClick={() => {
            setEditingItem(null);
            setCueError(null);
          }}
        >
          <div
            ref={cueDialogRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6"
          >
            <h3 id="ros-cues-title" className="text-lg font-bold">
              Edit Team Cues — {editingItem.title}
            </h3>
            <p className="mt-1 text-xs text-[var(--tacc-text-muted)]">
              Only the cue columns permitted for your role are editable.
            </p>

            {cueError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-600/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-[var(--tacc-danger-text)]"
              >
                {cueError}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-3 text-xs">
              <label className="flex flex-col gap-1 font-medium">
                <span className="text-[#9E2F0A] dark:text-[#FF9870]">
                  Music Cue
                </span>
                <input
                  disabled={!canMusic}
                  maxLength={240}
                  value={cueMusic}
                  onChange={(e) => setCueMusic(e.target.value)}
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base disabled:opacity-45 md:h-9 md:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 font-medium">
                <span className="text-sky-800 dark:text-sky-300">Tech Cue</span>
                <input
                  disabled={!canTech}
                  maxLength={240}
                  value={cueTech}
                  onChange={(e) => setCueTech(e.target.value)}
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base disabled:opacity-45 md:h-9 md:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 font-medium">
                <span className="text-violet-800 dark:text-violet-300">
                  Presentor Cue
                </span>
                <input
                  disabled={!canPresentor}
                  maxLength={240}
                  value={cuePresentor}
                  onChange={(e) => setCuePresentor(e.target.value)}
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base disabled:opacity-45 md:h-9 md:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 font-medium">
                <span className="text-emerald-800 dark:text-emerald-300">
                  Usher Cue
                </span>
                <input
                  disabled={!canUsher}
                  maxLength={240}
                  value={cueUsher}
                  onChange={(e) => setCueUsher(e.target.value)}
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base disabled:opacity-45 md:h-9 md:text-sm"
                />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setCueError(null);
                }}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-xs md:min-h-9"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveCues()}
                className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-xs font-semibold text-[#121214] disabled:opacity-50 md:min-h-9"
              >
                {busy ? 'Saving...' : 'Save Cues'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
