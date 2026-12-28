'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ALL_KEYS } from '@paw/chord-engine';
import {
  can,
  formatDurationLabel,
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
  const [templates, setTemplates] = useState<ServiceTemplate[]>([]);
  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editingItem, setEditingItem] = useState<RunOfShowItem | null>(null);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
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

  const loadAll = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    const [rosRes, tplRes, songsRes] = await Promise.all([
      fetch(`/api/v1/services/${serviceId}/run-of-show`, { cache: 'no-store' }),
      fetch('/api/v1/templates', { cache: 'no-store' }),
      fetch('/api/v1/songs', { cache: 'no-store' }),
    ]);

    if (rosRes.ok) {
      setData(runOfShowResponseSchema.parse(await rosRes.json()).data);
    }
    if (tplRes.ok) {
      const list = templatesListResponseSchema.parse(await tplRes.json()).data;
      setTemplates(list);
      setSelectedTemplateId((prev) => prev || list[0]?.id || '');
    }
    if (songsRes.ok) {
      setSongs(songsListResponseSchema.parse(await songsRes.json()).data.items);
    }
  }, [actor, serviceId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, me?.profile.id, me?.profile.role]);

  async function applyTemplate(mode: 'replace' | 'append') {
    if (!selectedTemplateId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/services/${serviceId}/apply-template`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ templateId: selectedTemplateId, mode }),
      });
      if (!res.ok) {
        setNotice({ type: 'error', text: 'Failed to apply template.' });
        return;
      }
      setData(runOfShowResponseSchema.parse(await res.json()).data);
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
    setBusy(true);
    try {
      const linkedSong = songs.find((s) => s.id === songId);
      const effectiveTitle = title.trim() || linkedSong?.title || '';
      if (!effectiveTitle) return;

      const res = await fetch(`/api/v1/services/${serviceId}/run-of-show`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          itemType,
          title: effectiveTitle,
          durationSeconds: Math.max(0, Math.round(Number(durationMinutes) * 60)),
          songId: itemType === 'song' && songId ? songId : null,
          songKeyOverride:
            itemType === 'song' && songKeyOverride ? songKeyOverride : null,
          assigneeLabel: assigneeLabel.trim() || null,
        }),
      });
      if (!res.ok) {
        setNotice({ type: 'error', text: 'Could not add timeline item.' });
        return;
      }
      setTitle('');
      setSongId('');
      setSongKeyOverride('');
      setAssigneeLabel('');
      setShowAdd(false);
      setNotice({ type: 'success', text: 'Timeline item added.' });
      await loadAll();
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
    try {
      const res = await fetch(
        `/api/v1/services/${serviceId}/run-of-show/reorder`,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ orderedItemIds: next.map((i) => i.id) }),
        },
      );
      if (res.ok) {
        setData(runOfShowResponseSchema.parse(await res.json()).data);
      }
    } finally {
      setBusy(false);
    }
  }

  async function deleteItem(itemId: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/run-of-show/${itemId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setNotice({ type: 'success', text: 'Removed item from timeline.' });
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  function openCueEditor(item: RunOfShowItem) {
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
    try {
      const res = await fetch(`/api/v1/run-of-show/${editingItem.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not save cues.',
        });
        return;
      }
      setEditingItem(null);
      setNotice({ type: 'success', text: 'Team cues updated.' });
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  const canEditAnyCue = canMusic || canTech || canPresentor || canUsher;

  return (
    <div className="flex flex-col gap-4">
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

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span>
            Start:{' '}
            <strong className="font-mono text-[#FBB03B]">
              {data?.startTime ?? '—'}
            </strong>
          </span>
          <span>
            Est. End:{' '}
            <strong className="font-mono text-[#F15A24]">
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
            <select
              value={selectedTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2.5 py-1.5 text-xs"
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
              onClick={() => void applyTemplate('replace')}
              className="rounded-lg border border-[var(--tacc-border)] px-2.5 py-1.5 text-xs font-medium hover:border-[#F15A24]"
            >
              Apply (Replace)
            </button>
            <button
              type="button"
              disabled={busy || !selectedTemplateId}
              onClick={() => void applyTemplate('append')}
              className="rounded-lg border border-[var(--tacc-border)] px-2.5 py-1.5 text-xs font-medium hover:border-[#FBB03B]"
            >
              Append
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="rounded-lg bg-[#F15A24] px-3 py-1.5 text-xs font-semibold text-[#121214] hover:bg-[#FBB03B]"
            >
              + Add Item
            </button>
          </div>
        )}
      </div>

      {!data || data.items.length === 0 ? (
        <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center text-sm text-[var(--tacc-text-muted)]">
          No run-of-show items yet. Apply a Service Template or add an item to
          begin.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)]">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/70 text-[11px] font-semibold tracking-wider text-[var(--tacc-text-muted)] uppercase">
              <tr>
                <th className="px-3 py-2.5">Time</th>
                <th className="px-3 py-2.5">Item / Linked Song</th>
                <th className="px-3 py-2.5 text-[#E52521]">Music Cue</th>
                <th className="px-3 py-2.5 text-[#F15A24]">Tech Cue</th>
                <th className="px-3 py-2.5 text-[#FBB03B]">Presentor Cue</th>
                <th className="px-3 py-2.5">Usher Cue</th>
                {(canEditStructure || canEditAnyCue) && (
                  <th className="px-3 py-2.5 text-right">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--tacc-border)]">
              {data.items.map((item, idx) => (
                <tr key={item.id} className="align-top">
                  <td className="whitespace-nowrap px-3 py-3 font-mono">
                    <div className="font-bold text-[#FBB03B]">
                      {item.startTimestamp}
                    </div>
                    <div className="text-[10px] text-[var(--tacc-text-muted)]">
                      {formatDurationLabel(item.durationSeconds)}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-[var(--tacc-text)]">
                      {item.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[var(--tacc-surface-muted)] px-1.5 py-0.5 text-[10px] uppercase">
                        {item.itemType}
                      </span>
                      {item.assigneeLabel && (
                        <span className="text-[11px] text-[var(--tacc-text-muted)]">
                          {item.assigneeLabel}
                        </span>
                      )}
                      {item.songId && item.effectiveKey && (
                        <Link
                          href={`/songs/${item.songId}?key=${encodeURIComponent(item.effectiveKey)}`}
                          className="rounded bg-[#F15A24]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F15A24] hover:bg-[#F15A24]/25"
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
                              disabled={busy || idx === 0}
                              onClick={() => void moveItem(idx, -1)}
                              className="rounded border border-[var(--tacc-border)] px-1.5 py-0.5 disabled:opacity-30"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={busy || idx === data.items.length - 1}
                              onClick={() => void moveItem(idx, 1)}
                              className="rounded border border-[var(--tacc-border)] px-1.5 py-0.5 disabled:opacity-30"
                            >
                              ↓
                            </button>
                          </>
                        )}
                        {canEditAnyCue && (
                          <button
                            type="button"
                            onClick={() => openCueEditor(item)}
                            className="rounded border border-[#FBB03B]/40 px-2 py-0.5 text-[#FBB03B]"
                          >
                            Cues
                          </button>
                        )}
                        {canEditStructure && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void deleteItem(item.id)}
                            className="rounded border border-[#E52521]/40 px-2 py-0.5 text-[#E52521]"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={(e) => void addItem(e)}
            className="w-full max-w-md rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6"
          >
            <h3 className="text-lg font-bold">Add Run-of-Show Item</h3>
            <div className="mt-4 flex flex-col gap-3 text-xs">
              <label className="flex flex-col gap-1 font-medium">
                Type
                <select
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value as RunItemType)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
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
                      className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-2 text-sm"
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
                      className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-2 text-sm"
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
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Offering Prayer"
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 font-medium">
                  Duration (mins)
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                  />
                </label>
                <label className="flex flex-col gap-1 font-medium">
                  Person / Role
                  <input
                    value={assigneeLabel}
                    onChange={(e) => setAssigneeLabel(e.target.value)}
                    placeholder="Host / Leader"
                    className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                  />
                </label>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#F15A24] px-4 py-2 text-xs font-semibold text-[#121214]"
              >
                Add to Timeline
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Column-Scoped Cue Editor Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
            <h3 className="text-lg font-bold">
              Edit Team Cues — {editingItem.title}
            </h3>
            <p className="mt-1 text-xs text-[var(--tacc-text-muted)]">
              Only the cue columns permitted for your role are editable.
            </p>
            <div className="mt-4 flex flex-col gap-3 text-xs">
              <label className="flex flex-col gap-1 font-medium">
                <span className="text-[#E52521]">Music Cue</span>
                <input
                  disabled={!canMusic}
                  value={cueMusic}
                  onChange={(e) => setCueMusic(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm disabled:opacity-45"
                />
              </label>
              <label className="flex flex-col gap-1 font-medium">
                <span className="text-[#F15A24]">Tech Cue</span>
                <input
                  disabled={!canTech}
                  value={cueTech}
                  onChange={(e) => setCueTech(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm disabled:opacity-45"
                />
              </label>
              <label className="flex flex-col gap-1 font-medium">
                <span className="text-[#FBB03B]">Presentor Cue</span>
                <input
                  disabled={!canPresentor}
                  value={cuePresentor}
                  onChange={(e) => setCuePresentor(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm disabled:opacity-45"
                />
              </label>
              <label className="flex flex-col gap-1 font-medium">
                Usher Cue
                <input
                  disabled={!canUsher}
                  value={cueUsher}
                  onChange={(e) => setCueUsher(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm disabled:opacity-45"
                />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveCues()}
                className="rounded-lg bg-[#F15A24] px-4 py-2 text-xs font-semibold text-[#121214]"
              >
                Save Cues
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
