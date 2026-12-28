'use client';

import { useState, type FormEvent } from 'react';
import { can, type Position, type TeamWithPositions } from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';

interface PositionsTabProps {
  teams: TeamWithPositions[];
  onRefresh: () => Promise<void>;
  onNotice: (type: 'success' | 'error', text: string) => void;
}

const CATEGORY_PRESETS = [
  'Musician',
  'Singer',
  'Dancer',
  'Tech',
  'Presentors',
  'Ushering',
];

export function PositionsTab({
  teams,
  onRefresh,
  onNotice,
}: PositionsTabProps) {
  const { actor } = useApp();
  const canManage = actor ? can(actor, 'position:manage') : false;

  const [teamId, setTeamId] = useState(teams[0]?.id ?? '');
  const [category, setCategory] = useState('Musician');
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<Position | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const targetTeamId = teamId || teams[0]?.id;
    if (!targetTeamId || !name.trim() || !category.trim()) return;

    setBusy(true);
    try {
      const res = await fetch('/api/v1/positions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          teamId: targetTeamId,
          category: category.trim(),
          name: name.trim(),
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        onNotice('error', body.error?.message ?? 'Failed to add position.');
        return;
      }
      setName('');
      onNotice('success', `Added "${name.trim()}" under ${category.trim()}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleRename() {
    if (!editing) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/positions/${editing.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          category: editing.category,
          name: editing.name,
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        onNotice('error', body.error?.message ?? 'Failed to update position.');
        return;
      }
      onNotice('success', `Updated position "${editing.name}".`);
      setEditing(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function toggleArchive(pos: Position) {
    setBusy(true);
    try {
      const res = pos.isActive
        ? await fetch(`/api/v1/positions/${pos.id}`, { method: 'DELETE' })
        : await fetch(`/api/v1/positions/${pos.id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ isActive: true }),
          });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        onNotice('error', body.error?.message ?? 'Failed to update status.');
        return;
      }
      onNotice(
        'success',
        pos.isActive ? `Archived "${pos.name}".` : `Restored "${pos.name}".`,
      );
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {canManage && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="grid gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4 sm:grid-cols-4"
        >
          <select
            value={teamId || teams[0]?.id || ''}
            onChange={(e) => setTeamId(e.target.value)}
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            list="paw-category-presets"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Category (e.g. Musician)"
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
            required
          />
          <datalist id="paw-category-presets">
            {CATEGORY_PRESETS.map((preset) => (
              <option key={preset} value={preset} />
            ))}
          </datalist>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Position name (e.g. Violin)"
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
            required
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
          >
            Add Position
          </button>
        </form>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {teams.map((team) => {
          const grouped = new Map<string, Position[]>();
          for (const pos of team.positions) {
            const list = grouped.get(pos.category) ?? [];
            list.push(pos);
            grouped.set(pos.category, list);
          }

          return (
            <section
              key={team.id}
              className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
            >
              <h3 className="text-base font-bold">{team.name}</h3>
              <p className="mt-1 text-xs text-[var(--tacc-text-muted)]">
                Leads:{' '}
                {team.leads.length > 0
                  ? team.leads.map((l) => l.fullName).join(', ')
                  : 'Unassigned'}
              </p>

              <div className="mt-4 flex flex-col gap-4">
                {Array.from(grouped.entries()).map(([cat, list]) => (
                  <div key={cat}>
                    <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-[#FBB03B] uppercase">
                      {cat}
                    </p>
                    <ul className="flex flex-col gap-1.5">
                      {list.map((pos) => (
                        <li
                          key={pos.id}
                          className={`flex items-center justify-between gap-2 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-3 py-1.5 text-sm ${
                            pos.isActive ? '' : 'opacity-50'
                          }`}
                        >
                          <span className={pos.isActive ? '' : 'line-through'}>
                            {pos.name}
                          </span>
                          {canManage && (
                            <span className="flex items-center gap-1.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() => setEditing({ ...pos })}
                                className="text-[var(--tacc-text-muted)] hover:text-[#FBB03B]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void toggleArchive(pos)}
                                className="text-[var(--tacc-text-muted)] hover:text-[#E52521]"
                              >
                                {pos.isActive ? 'Archive' : 'Restore'}
                              </button>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
            <h3 className="text-lg font-bold">Edit Position</h3>
            <div className="mt-4 flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs font-medium">
                Category
                <input
                  type="text"
                  value={editing.category}
                  onChange={(e) =>
                    setEditing({ ...editing, category: e.target.value })
                  }
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Name
                <input
                  type="text"
                  value={editing.name}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRename()}
                className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
