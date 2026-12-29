'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  blockoutResponseSchema,
  blockoutsListResponseSchema,
  can,
  deleteResourceResponseSchema,
  swapResponseSchema,
  swapsListResponseSchema,
  type ApiErrorDetail,
  type BlockoutDate,
  type SwapRequest,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { apiFetch } from '@/lib/api/client';
import { useDialogBehavior } from '@/lib/ui/useDialogBehavior';

const SWAP_STATUS_STYLE: Record<SwapRequest['status'], string> = {
  pending_peer: 'bg-[#FBB03B]/20 text-[var(--tacc-amber-text)]',
  pending_lead: 'bg-[#F15A24]/15 text-[var(--tacc-accent-text)]',
  approved: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
  rejected: 'bg-red-500/15 text-[var(--tacc-danger-text)]',
  cancelled: 'bg-[var(--tacc-border)] text-[var(--tacc-text-muted)]',
};

interface PendingSwapConflict {
  swap: SwapRequest;
  message: string;
  details: ApiErrorDetail[];
}

export function AvailabilityWorkspace() {
  const { actor, me } = useApp();
  const canViewAll = actor ? can(actor, 'blockout:view_all') : false;
  const canReviewAnySwap = actor
    ? actor.role === 'ministry_admin' ||
      actor.ledTeamIds.some((teamId) =>
        can(actor, 'swap:lead_review', { teamId }),
      )
    : false;

  const [blockouts, setBlockouts] = useState<BlockoutDate[]>([]);
  const [swaps, setSwaps] = useState<SwapRequest[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [partialWarning, setPartialWarning] = useState<string | null>(null);

  const [startDate, setStartDate] = useState('2027-01-17');
  const [endDate, setEndDate] = useState('2027-01-17');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [confirmDeleteBlockoutId, setConfirmDeleteBlockoutId] = useState<
    string | null
  >(null);
  const [deletingBlockoutId, setDeletingBlockoutId] = useState<string | null>(
    null,
  );
  const [swapConflictModal, setSwapConflictModal] =
    useState<PendingSwapConflict | null>(null);

  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null);
  const conflictDialogRef = useRef<HTMLDivElement | null>(null);
  const startDateRef = useRef<HTMLInputElement | null>(null);

  useDialogBehavior({
    open: Boolean(swapConflictModal),
    containerRef: conflictDialogRef,
    onEscape: () => setSwapConflictModal(null),
  });

  useEffect(() => {
    if (confirmDeleteBlockoutId) {
      requestAnimationFrame(() => cancelDeleteRef.current?.focus());
    }
  }, [confirmDeleteBlockoutId]);

  const loadAll = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!actor || actor.status !== 'active') return;
      if (!options?.silent) {
        setLoadState('loading');
      }
      setLoadError(null);
      setPartialWarning(null);

      const [blkRes, swapRes] = await Promise.all([
        apiFetch('/api/v1/blockouts', blockoutsListResponseSchema),
        apiFetch('/api/v1/swaps', swapsListResponseSchema),
      ]);

      if (!blkRes.ok && !swapRes.ok) {
        if (!options?.silent) {
          setLoadError(blkRes.message || swapRes.message);
          setLoadState('error');
        } else {
          setNotice({
            type: 'error',
            text: blkRes.message || swapRes.message,
          });
        }
        return;
      }

      const warnings: string[] = [];
      if (blkRes.ok) {
        setBlockouts(blkRes.data);
      } else {
        warnings.push('blockout dates');
      }
      if (swapRes.ok) {
        setSwaps(swapRes.data);
      } else {
        warnings.push('swap requests');
      }

      setLoadState('ready');
      if (warnings.length > 0) {
        setPartialWarning(
          `Could not refresh ${warnings.join(' and ')}. Retry to load the latest updates.`,
        );
      }
    },
    [actor],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll, me?.profile.id, me?.profile.role]);

  async function addBlockout(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);

    if (!startDate || !endDate) {
      setFormError('Please select both a start date and an end date.');
      startDateRef.current?.focus();
      return;
    }
    if (endDate < startDate) {
      setFormError('End date must be on or after start date.');
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch('/api/v1/blockouts', blockoutResponseSchema, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          startDate,
          endDate,
          reason: reason.trim() || null,
        }),
      });
      if (!res.ok) {
        const firstDetail = res.details?.[0]?.message;
        setFormError(
          firstDetail ? `${res.message} ${firstDetail}` : res.message,
        );
        return;
      }
      setReason('');
      setNotice({ type: 'success', text: 'Blockout date saved.' });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function removeBlockout(id: string) {
    setDeletingBlockoutId(id);
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/blockouts/${id}`,
        deleteResourceResponseSchema,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setConfirmDeleteBlockoutId(null);
      setNotice({ type: 'success', text: 'Blockout date removed.' });
      await loadAll({ silent: true });
    } finally {
      setDeletingBlockoutId(null);
      setBusy(false);
    }
  }

  async function peerRespond(swapId: string, action: 'accept' | 'decline') {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/swaps/${swapId}/peer-respond`,
        swapResponseSchema,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action }),
        },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setNotice({
        type: 'success',
        text:
          action === 'accept'
            ? 'Accepted! Sent to Team Lead for final approval.'
            : 'Swap declined.',
      });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function leadReview(
    swap: SwapRequest,
    action: 'approve' | 'reject',
    allowConflictOverride = false,
  ) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/swaps/${swap.id}/lead-review`,
        swapResponseSchema,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action, allowConflictOverride }),
        },
      );
      if (!res.ok) {
        if (
          res.status === 409 &&
          (res.code === 'CONFLICT_BLOCKOUT_DATE' ||
            res.code === 'CONFLICT_DOUBLE_BOOKED')
        ) {
          setSwapConflictModal({
            swap,
            message: res.message,
            details: res.details ?? [],
          });
          return;
        }
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setSwapConflictModal(null);
      setNotice({
        type: 'success',
        text:
          action === 'approve'
            ? allowConflictOverride
              ? 'Swap approved with conflict override and roster updated!'
              : 'Swap approved and roster updated!'
            : 'Swap rejected.',
      });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function cancelSwap(swapId: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/swaps/${swapId}/cancel`,
        swapResponseSchema,
        { method: 'POST' },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setNotice({ type: 'success', text: 'Swap request cancelled.' });
      await loadAll({ silent: true });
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
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Availability &amp; Swaps Hub
        </h1>
        <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
          Manage your blockout dates, respond to teammate swap requests, and
          approve team swaps.
        </p>
      </header>

      {partialWarning && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FBB03B]/50 bg-[#FBB03B]/15 px-4 py-2.5 text-xs font-medium text-[var(--tacc-amber-text)]"
        >
          <span>{partialWarning}</span>
          <button
            type="button"
            onClick={() => void loadAll({ silent: true })}
            className="inline-flex min-h-11 items-center rounded px-2 font-semibold underline md:min-h-8"
          >
            Retry
          </button>
        </div>
      )}

      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/40 dark:text-emerald-300'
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

      {loadState === 'loading' ? (
        <div
          aria-label="Loading availability and swaps"
          className="flex flex-col gap-4"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
            >
              <div className="h-5 w-48 animate-pulse rounded bg-[var(--tacc-surface-muted)]" />
              <div className="h-12 w-full animate-pulse rounded-lg bg-[var(--tacc-surface-muted)]" />
            </div>
          ))}
        </div>
      ) : loadState === 'error' ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-xl border border-red-600/40 bg-red-500/10 p-6 text-sm text-[var(--tacc-danger-text)]"
        >
          <p className="font-semibold">
            {loadError ?? 'Failed to load availability data.'}
          </p>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex min-h-11 items-center rounded-lg border border-current px-4 py-2 text-sm font-semibold hover:bg-red-500/10 md:min-h-9"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {/* Incoming Peer Swap Requests */}
          <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold">Incoming Swap Requests</h2>
              <span className="rounded-full bg-[#FBB03B]/20 px-2.5 py-0.5 text-xs font-semibold text-[var(--tacc-amber-text)] tabular-nums">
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
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#FBB03B]/35 bg-[var(--tacc-surface-muted)]/60 p-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {swap.requesterName} asks you to cover{' '}
                        <span className="text-[var(--tacc-amber-text)]">
                          {swap.positionName}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--tacc-text-muted)] tabular-nums">
                        {swap.serviceTitle} ({swap.serviceDate} ·{' '}
                        {swap.startTime})
                        {swap.reason ? ` — "${swap.reason}"` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void peerRespond(swap.id, 'accept')}
                        className="inline-flex min-h-11 items-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 md:min-h-9"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void peerRespond(swap.id, 'decline')}
                        className="inline-flex min-h-11 items-center rounded-lg border border-red-600/40 px-3 py-1.5 text-xs font-semibold text-[var(--tacc-danger-text)] hover:bg-red-500/10 disabled:opacity-50 md:min-h-9"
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
          {canReviewAnySwap && (
            <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">
                  Team Lead Approval Queue
                </h2>
                <span className="rounded-full bg-[#F15A24]/15 px-2.5 py-0.5 text-xs font-semibold text-[var(--tacc-accent-text)] tabular-nums">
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
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F15A24]/35 bg-[var(--tacc-surface-muted)]/60 p-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {swap.requesterName} → {swap.targetMemberName} (
                          {swap.positionName})
                        </p>
                        <p className="text-xs text-[var(--tacc-text-muted)] tabular-nums">
                          {swap.serviceTitle} ({swap.serviceDate}) ·{' '}
                          {swap.teamName}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void leadReview(swap, 'approve')}
                          className="inline-flex min-h-11 items-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 md:min-h-9"
                        >
                          Approve &amp; Reassign
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void leadReview(swap, 'reject')}
                          className="inline-flex min-h-11 items-center rounded-lg border border-red-600/40 px-3 py-1.5 text-xs font-semibold text-[var(--tacc-danger-text)] hover:bg-red-500/10 disabled:opacity-50 md:min-h-9"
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
                    <div className="min-w-0">
                      <span className="font-semibold">{swap.positionName}</span>{' '}
                      → {swap.targetMemberName}
                      <span className="ml-2 text-xs text-[var(--tacc-text-muted)] tabular-nums">
                        {swap.serviceTitle} ({swap.serviceDate})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${SWAP_STATUS_STYLE[swap.status]}`}
                      >
                        {swap.status.replace('_', ' ')}
                      </span>
                      {(swap.status === 'pending_peer' ||
                        swap.status === 'pending_lead') && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void cancelSwap(swap.id)}
                          className="inline-flex min-h-11 items-center rounded px-2 text-xs font-medium text-[var(--tacc-danger-text)] hover:underline disabled:opacity-50 md:min-h-8"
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

            {formError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-600/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-[var(--tacc-danger-text)]"
              >
                {formError}
              </div>
            )}

            <form
              noValidate
              onSubmit={(e) => void addBlockout(e)}
              className="mt-3 grid items-end gap-3 sm:grid-cols-4"
            >
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="blk-start-date"
                  className="text-xs font-semibold text-[var(--tacc-text-muted)]"
                >
                  Start Date
                </label>
                <input
                  ref={startDateRef}
                  id="blk-start-date"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base tabular-nums md:h-9 md:text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="blk-end-date"
                  className="text-xs font-semibold text-[var(--tacc-text-muted)]"
                >
                  End Date
                </label>
                <input
                  id="blk-end-date"
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  className="h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base tabular-nums md:h-9 md:text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="blk-reason"
                  className="text-xs font-semibold text-[var(--tacc-text-muted)]"
                >
                  Reason (optional)
                </label>
                <input
                  id="blk-reason"
                  type="text"
                  maxLength={240}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Family trip / Work shift"
                  className="h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] transition-colors hover:bg-[#FBB03B] disabled:opacity-50 md:min-h-9"
              >
                {busy ? 'Saving...' : 'Add Blockout'}
              </button>
            </form>

            <ul className="mt-4 flex flex-col gap-2">
              {mine.length === 0 ? (
                <li className="text-sm text-[var(--tacc-text-muted)]">
                  No personal blockout dates set.
                </li>
              ) : (
                mine.map((blk) => {
                  const isConfirming = confirmDeleteBlockoutId === blk.id;
                  const isDeleting = deletingBlockoutId === blk.id;

                  return (
                    <li
                      key={blk.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold tabular-nums">
                          {blk.startDate}
                          {blk.endDate !== blk.startDate
                            ? ` → ${blk.endDate}`
                            : ''}
                        </span>
                        {blk.reason && (
                          <span className="ml-2 text-xs text-[var(--tacc-text-muted)]">
                            {blk.reason}
                          </span>
                        )}
                      </div>

                      {isConfirming ? (
                        <div
                          role="alert"
                          className="flex flex-wrap items-center gap-2"
                        >
                          <span className="text-xs font-medium text-[var(--tacc-danger-text)]">
                            Remove this blockout?
                          </span>
                          <button
                            ref={cancelDeleteRef}
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteBlockoutId(null)}
                            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 text-xs font-medium disabled:opacity-50 md:min-h-8"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void removeBlockout(blk.id)}
                            className="inline-flex min-h-11 items-center rounded-lg bg-[#B91C1C] px-3 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50 md:min-h-8"
                          >
                            {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteBlockoutId(blk.id)}
                          className="inline-flex min-h-11 items-center rounded px-2 text-xs font-medium text-[var(--tacc-danger-text)] hover:underline disabled:opacity-50 md:min-h-8"
                        >
                          Delete
                        </button>
                      )}
                    </li>
                  );
                })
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
                  teamOthers.map((blk) => {
                    const isConfirming = confirmDeleteBlockoutId === blk.id;
                    const isDeleting = deletingBlockoutId === blk.id;

                    return (
                      <li
                        key={blk.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-3 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <strong>{blk.memberName}</strong>
                          <span className="ml-2 text-xs text-[var(--tacc-amber-text)] tabular-nums">
                            {blk.startDate}
                            {blk.endDate !== blk.startDate
                              ? ` → ${blk.endDate}`
                              : ''}
                          </span>
                          {blk.reason && (
                            <span className="ml-2 text-xs text-[var(--tacc-text-muted)]">
                              {blk.reason}
                            </span>
                          )}
                        </div>
                        {actor?.role === 'ministry_admin' &&
                          (isConfirming ? (
                            <div
                              role="alert"
                              className="flex flex-wrap items-center gap-2"
                            >
                              <span className="text-xs font-medium text-[var(--tacc-danger-text)]">
                                Remove {blk.memberName}&apos;s blockout?
                              </span>
                              <button
                                ref={cancelDeleteRef}
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteBlockoutId(null)}
                                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 text-xs font-medium disabled:opacity-50 md:min-h-8"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void removeBlockout(blk.id)}
                                className="inline-flex min-h-11 items-center rounded-lg bg-[#B91C1C] px-3 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50 md:min-h-8"
                              >
                                {isDeleting ? 'Removing...' : 'Confirm Delete'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteBlockoutId(blk.id)}
                              className="inline-flex min-h-11 items-center rounded px-2 text-xs font-medium text-[var(--tacc-danger-text)] hover:underline disabled:opacity-50 md:min-h-8"
                            >
                              Remove
                            </button>
                          ))}
                      </li>
                    );
                  })
                )}
              </ul>
            </section>
          )}
        </>
      )}

      {/* Swap Approval Conflict Override Modal */}
      {swapConflictModal && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="swap-conflict-title"
          onClick={() => setSwapConflictModal(null)}
        >
          <div
            ref={conflictDialogRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#FBB03B]/50 bg-[var(--tacc-surface)] p-6"
          >
            <span className="inline-flex rounded-full bg-[#FBB03B]/20 px-2.5 py-0.5 text-xs font-semibold text-[var(--tacc-amber-text)]">
              Conflict Warning
            </span>
            <h3 id="swap-conflict-title" className="mt-3 text-lg font-bold">
              Approve Swap: {swapConflictModal.swap.targetMemberName}
            </h3>
            <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
              {swapConflictModal.message}
            </p>
            {swapConflictModal.details.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1.5 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] p-3 text-xs">
                {swapConflictModal.details.map((d, idx) => (
                  <li key={`${d.code}-${idx}`}>{d.message}</li>
                ))}
              </ul>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSwapConflictModal(null)}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm md:min-h-10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void leadReview(swapConflictModal.swap, 'approve', true)
                }
                className="inline-flex min-h-11 items-center rounded-lg bg-[#FBB03B] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#F15A24] disabled:opacity-50 md:min-h-10"
              >
                {busy ? 'Approving...' : 'Approve Anyway (Override)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
