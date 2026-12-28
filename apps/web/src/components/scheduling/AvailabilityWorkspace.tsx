'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  blockoutsListResponseSchema,
  can,
  swapsListResponseSchema,
  type BlockoutDate,
  type SwapRequest,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';

const SWAP_STATUS_STYLE: Record<SwapRequest['status'], string> = {
  pending_peer: 'bg-[#FBB03B]/15 text-[#FBB03B]',
  pending_lead: 'bg-[#F15A24]/15 text-[#F15A24]',
  approved: 'bg-emerald-500/15 text-emerald-400',
  rejected: 'bg-[#E52521]/15 text-[#E52521]',
  cancelled: 'bg-[var(--tacc-border)] text-[var(--tacc-text-muted)]',
};

export function AvailabilityWorkspace() {
  const { actor, me } = useApp();
  const canViewAll = actor ? can(actor, 'blockout:view_all') : false;
  const isLeadOrAdmin = Boolean(
    actor && (actor.role === 'ministry_admin' || actor.role === 'team_lead'),
  );

  const [blockouts, setBlockouts] = useState<BlockoutDate[]>([]);
  const [swaps, setSwaps] = useState<SwapRequest[]>([]);
  const [startDate, setStartDate] = useState('2027-01-17');
  const [endDate, setEndDate] = useState('2027-01-17');
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    try {
      const [blkRes, swapRes] = await Promise.all([
        fetch('/api/v1/blockouts', { cache: 'no-store' }),
        fetch('/api/v1/swaps', { cache: 'no-store' }),
      ]);
      if (blkRes.ok) {
        setBlockouts(blockoutsListResponseSchema.parse(await blkRes.json()).data);
      }
      if (swapRes.ok) {
        setSwaps(swapsListResponseSchema.parse(await swapRes.json()).data);
      }
    } catch {
      setNotice({ type: 'error', text: 'Failed to load availability data.' });
    }
  }, [actor]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, me?.profile.id, me?.profile.role]);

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
      await loadAll();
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
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function peerRespond(swapId: string, action: 'accept' | 'decline') {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/swaps/${swapId}/peer-respond`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not respond to swap.',
        });
        return;
      }
      setNotice({
        type: 'success',
        text:
          action === 'accept'
            ? 'Accepted! Sent to Team Lead for final approval.'
            : 'Swap declined.',
      });
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function leadReview(swapId: string, action: 'approve' | 'reject') {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/swaps/${swapId}/lead-review`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not review swap.',
        });
        return;
      }
      setNotice({
        type: 'success',
        text:
          action === 'approve'
            ? 'Swap approved and roster updated!'
            : 'Swap rejected.',
      });
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function cancelSwap(swapId: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/swaps/${swapId}/cancel`, {
        method: 'POST',
      });
      if (res.ok) {
        setNotice({ type: 'success', text: 'Swap request cancelled.' });
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  const mine = blockouts.filter((b) => b.profileId === me?.profile.id);
  const teamOthers = blockouts.filter((b) => b.profileId !== me?.profile.id);

  const incomingSwaps = swaps.filter(
    (s) => s.targetProfileId === me?.profile.id && s.status === 'pending_peer',
  );
  const outgoingSwaps = swaps.filter((s) => s.requesterId === me?.profile.id);
  const leadQueue = swaps.filter(
    (s) =>
      actor &&
      s.status === 'pending_lead' &&
      can(actor, 'swap:lead_review', { teamId: s.teamId }),
  );

  return (
    <div className="flex flex-col gap-5">
      <header>
        <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
          Slices 2 &amp; 3 · Blockouts &amp; Swaps
        </span>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Availability &amp; Swaps Hub
        </h1>
        <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
          Manage your blockout dates, respond to teammate swap requests, and
          approve team swaps.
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

      {/* Incoming Peer Swap Requests */}
      <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Incoming Swap Requests</h2>
          <span className="rounded-full bg-[#FBB03B]/15 px-2.5 py-0.5 text-xs font-semibold text-[#FBB03B]">
            {incomingSwaps.length} pending
          </span>
        </div>
        {incomingSwaps.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--tacc-text-muted)]">
            No teammates are waiting on your swap response right now.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2.5">
            {incomingSwaps.map((swap) => (
              <li
                key={swap.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FBB03B]/30 bg-[var(--tacc-surface-muted)]/60 p-3 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {swap.requesterName} asks you to cover{' '}
                    <span className="text-[#FBB03B]">{swap.positionName}</span>
                  </p>
                  <p className="text-xs text-[var(--tacc-text-muted)]">
                    {swap.serviceTitle} ({swap.serviceDate} · {swap.startTime})
                    {swap.reason ? ` — "${swap.reason}"` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void peerRespond(swap.id, 'accept')}
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#121214]"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void peerRespond(swap.id, 'decline')}
                    className="rounded-lg border border-[#E52521]/40 px-3 py-1.5 text-xs font-semibold text-[#E52521]"
                  >
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Team Lead Approval Queue */}
      {isLeadOrAdmin && (
        <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Team Lead Approval Queue</h2>
            <span className="rounded-full bg-[#F15A24]/15 px-2.5 py-0.5 text-xs font-semibold text-[#F15A24]">
              {leadQueue.length} to review
            </span>
          </div>
          {leadQueue.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--tacc-text-muted)]">
              No peer-accepted swaps awaiting your approval.
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2.5">
              {leadQueue.map((swap) => (
                <li
                  key={swap.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F15A24]/30 bg-[var(--tacc-surface-muted)]/60 p-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">
                      {swap.requesterName} → {swap.targetMemberName} (
                      {swap.positionName})
                    </p>
                    <p className="text-xs text-[var(--tacc-text-muted)]">
                      {swap.serviceTitle} ({swap.serviceDate}) · {swap.teamName}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void leadReview(swap.id, 'approve')}
                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#121214]"
                    >
                      Approve &amp; Reassign
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void leadReview(swap.id, 'reject')}
                      className="rounded-lg border border-[#E52521]/40 px-3 py-1.5 text-xs font-semibold text-[#E52521]"
                    >
                      Reject
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* My Outgoing Swaps */}
      {outgoingSwaps.length > 0 && (
        <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
          <h2 className="text-base font-bold">My Outgoing Swap Requests</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {outgoingSwaps.map((swap) => (
              <li
                key={swap.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/50 px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-semibold">{swap.positionName}</span> →{' '}
                  {swap.targetMemberName}
                  <span className="ml-2 text-xs text-[var(--tacc-text-muted)]">
                    {swap.serviceTitle} ({swap.serviceDate})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${SWAP_STATUS_STYLE[swap.status]}`}
                  >
                    {swap.status.replace('_', ' ')}
                  </span>
                  {(swap.status === 'pending_peer' ||
                    swap.status === 'pending_lead') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void cancelSwap(swap.id)}
                      className="text-xs text-[#E52521] hover:underline"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Blockout Dates */}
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
    </div>
  );
}
