'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  blockoutsListResponseSchema,
  can,
  type BlockoutDate,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';

export function AvailabilityWorkspace() {
  const { actor, me } = useApp();
  const canViewAll = actor ? can(actor, 'blockout:view_all') : false;

  const [blockouts, setBlockouts] = useState<BlockoutDate[]>([]);
  const [startDate, setStartDate] = useState('2027-01-17');
  const [endDate, setEndDate] = useState('2027-01-17');
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadBlockouts = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    try {
      const res = await fetch('/api/v1/blockouts', { cache: 'no-store' });
      if (!res.ok) return;
      setBlockouts(blockoutsListResponseSchema.parse(await res.json()).data);
    } catch {
      setNotice({ type: 'error', text: 'Failed to load blockout dates.' });
    }
  }, [actor]);

  useEffect(() => {
    void loadBlockouts();
  }, [loadBlockouts, me?.profile.id, me?.profile.role]);

  async function addBlockout(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/v1/blockouts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          startDate,
          endDate,
          reason: reason.trim() || null,
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not save blockout date.',
        });
        return;
      }
      setReason('');
      setNotice({ type: 'success', text: 'Blockout date saved.' });
      await loadBlockouts();
    } finally {
      setBusy(false);
    }
  }

  async function removeBlockout(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/blockouts/${id}`, { method: 'DELETE' });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not delete blockout date.',
        });
        return;
      }
      setNotice({ type: 'success', text: 'Blockout date removed.' });
      await loadBlockouts();
    } finally {
      setBusy(false);
    }
  }

  const mine = blockouts.filter((b) => b.profileId === me?.profile.id);
  const teamOthers = blockouts.filter((b) => b.profileId !== me?.profile.id);

  return (
    <div className="flex flex-col gap-5">
      <header>
        <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
          Slice 2 · Blockout Dates
        </span>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Availability &amp; Swaps
        </h1>
        <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
          Mark dates you are unavailable so Team Leads see automatic conflict
          warnings when rostering.
        </p>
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

      <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
        <h2 className="text-base font-bold">My Blockout Dates</h2>
        <form
          onSubmit={(e) => void addBlockout(e)}
          className="mt-3 grid gap-3 sm:grid-cols-4"
        >
          <input
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          />
          <input
            type="date"
            required
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (optional)"
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
          >
            Add Blockout
          </button>
        </form>

        <ul className="mt-4 flex flex-col gap-2">
          {mine.length === 0 ? (
            <li className="text-sm text-[var(--tacc-text-muted)]">
              No personal blockout dates set.
            </li>
          ) : (
            mine.map((blk) => (
              <li
                key={blk.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-semibold">
                    {blk.startDate}
                    {blk.endDate !== blk.startDate ? ` → ${blk.endDate}` : ''}
                  </span>
                  {blk.reason && (
                    <span className="ml-2 text-xs text-[var(--tacc-text-muted)]">
                      {blk.reason}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void removeBlockout(blk.id)}
                  className="text-xs font-medium text-[#E52521] hover:underline"
                >
                  Delete
                </button>
              </li>
            ))
          )}
        </ul>
      </section>

      {canViewAll && (
        <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
          <h2 className="text-base font-bold">Team Blockouts Overview</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {teamOthers.length === 0 ? (
              <li className="text-sm text-[var(--tacc-text-muted)]">
                No other team members have blockout dates scheduled.
              </li>
            ) : (
              teamOthers.map((blk) => (
                <li
                  key={blk.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-3 py-2 text-sm"
                >
                  <div>
                    <strong>{blk.memberName}</strong>
                    <span className="ml-2 text-xs text-[#FBB03B]">
                      {blk.startDate}
                      {blk.endDate !== blk.startDate ? ` → ${blk.endDate}` : ''}
                    </span>
                    {blk.reason && (
                      <span className="ml-2 text-xs text-[var(--tacc-text-muted)]">
                        {blk.reason}
                      </span>
                    )}
                  </div>
                  {actor?.role === 'ministry_admin' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void removeBlockout(blk.id)}
                      className="text-xs font-medium text-[#E52521] hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))
            )}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-dashed border-[var(--tacc-border)] bg-[var(--tacc-surface)]/60 p-5 text-sm text-[var(--tacc-text-muted)]">
        Peer-to-peer swap requests and Team Lead swap approvals activate in{' '}
        <strong className="text-[var(--tacc-text)]">Slice 3</strong>.
      </section>
    </div>
  );
}
