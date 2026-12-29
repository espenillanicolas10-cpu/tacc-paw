'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  assignmentResponseSchema,
  can,
  deleteResourceResponseSchema,
  membersListResponseSchema,
  sendServiceNotifyResponseSchema,
  serviceDetailResponseSchema,
  serviceSummaryResponseSchema,
  swapResponseSchema,
  teamsListResponseSchema,
  type ApiErrorDetail,
  type MemberDirectoryItem,
  type ServiceAssignment,
  type ServiceDetail,
  type TeamWithPositions,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { RunOfShowTab } from '@/components/run-of-show/RunOfShowTab';
import { apiFetch } from '@/lib/api/client';
import { loadOfflineSnapshot } from '@/lib/offline/db';
import { useDialogBehavior } from '@/lib/ui/useDialogBehavior';
import { ShareLineupButton } from './ShareLineupModal';

interface PendingConflictOverride {
  positionId: string;
  positionName: string;
  profileId: string;
  memberName: string;
  message: string;
  details: ApiErrorDetail[];
}

export function ServiceDetailWorkspace({ serviceId }: { serviceId: string }) {
  const { actor, me } = useApp();

  const [detail, setDetail] = useState<ServiceDetail | null>(null);
  const [activeTab, setActiveTab] = useState<'roster' | 'ros'>('roster');
  const [teams, setTeams] = useState<TeamWithPositions[]>([]);
  const [members, setMembers] = useState<MemberDirectoryItem[]>([]);
  const [selectedProfileByPos, setSelectedProfileByPos] = useState<
    Record<string, string>
  >({});
  const [conflictModal, setConflictModal] =
    useState<PendingConflictOverride | null>(null);
  const [declineTarget, setDeclineTarget] = useState<ServiceAssignment | null>(
    null,
  );
  const [declineReason, setDeclineReason] = useState('');
  const [swapTarget, setSwapTarget] = useState<ServiceAssignment | null>(null);
  const [swapPeerId, setSwapPeerId] = useState('');
  const [swapReason, setSwapReason] = useState('');
  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'offline';
    text: string;
  } | null>(null);
  const [partialWarning, setPartialWarning] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<
    'loading' | 'ready' | 'not_found' | 'forbidden' | 'error'
  >('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const conflictDialogRef = useRef<HTMLDivElement | null>(null);
  const declineDialogRef = useRef<HTMLDivElement | null>(null);
  const declineTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const swapDialogRef = useRef<HTMLDivElement | null>(null);
  const swapSelectRef = useRef<HTMLSelectElement | null>(null);

  useDialogBehavior({
    open: Boolean(conflictModal),
    containerRef: conflictDialogRef,
    onEscape: () => setConflictModal(null),
  });

  useDialogBehavior({
    open: Boolean(declineTarget),
    containerRef: declineDialogRef,
    initialFocusRef: declineTextareaRef,
    onEscape: () => setDeclineTarget(null),
  });

  useDialogBehavior({
    open: Boolean(swapTarget),
    containerRef: swapDialogRef,
    initialFocusRef: swapSelectRef,
    onEscape: () => setSwapTarget(null),
  });

  const loadAll = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!actor || actor.status !== 'active') return;
      if (!options?.silent) {
        setLoadState('loading');
      }
      setLoadError(null);
      setPartialWarning(null);

      const [svcRes, teamsRes, membersRes] = await Promise.all([
        apiFetch(`/api/v1/services/${serviceId}`, serviceDetailResponseSchema),
        apiFetch('/api/v1/teams', teamsListResponseSchema),
        apiFetch('/api/v1/members', membersListResponseSchema),
      ]);

      if (!svcRes.ok) {
        if (svcRes.networkError) {
          const cached = await loadOfflineSnapshot();
          const cachedSvc = cached?.services.find(
            (s) => s.service.id === serviceId,
          );
          if (cachedSvc) {
            setDetail(cachedSvc);
            setLoadState('ready');
            setNotice({
              type: 'offline',
              text: 'Offline mode — showing cached service roster.',
            });
            return;
          }
        }
        if (!options?.silent) {
          if (svcRes.status === 404) {
            setLoadState('not_found');
          } else if (svcRes.status === 403) {
            setLoadState('forbidden');
          } else {
            setLoadState('error');
          }
          setLoadError(svcRes.message);
        } else {
          setNotice({ type: 'error', text: svcRes.message });
        }
        return;
      }

      setDetail(svcRes.data);
      setLoadState('ready');

      const warnings: string[] = [];
      if (teamsRes.ok) {
        setTeams(teamsRes.data);
      } else {
        warnings.push('team positions');
      }
      if (membersRes.ok) {
        setMembers(
          membersRes.data.items.filter((m) => m.profile.status === 'active'),
        );
      } else {
        warnings.push('member directory');
      }

      if (warnings.length > 0) {
        setPartialWarning(
          `Some ${warnings.join(' and ')} data could not be loaded. Retry to refresh selectors.`,
        );
      }
    },
    [actor, serviceId],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll, me?.profile.id, me?.profile.role]);

  async function assignVolunteer(
    positionId: string,
    positionName: string,
    profileId: string,
    allowConflictOverride = false,
  ) {
    if (!profileId) return;
    setBusy(true);
    setNotice(null);
    try {
      const memberName =
        members.find((m) => m.profile.id === profileId)?.profile.fullName ??
        'Volunteer';

      const res = await apiFetch(
        `/api/v1/services/${serviceId}/assignments`,
        assignmentResponseSchema,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            positionId,
            profileId,
            allowConflictOverride,
          }),
        },
      );

      if (!res.ok) {
        if (
          res.status === 409 &&
          (res.code === 'CONFLICT_DOUBLE_BOOKED' ||
            res.code === 'CONFLICT_BLOCKOUT_DATE')
        ) {
          setConflictModal({
            positionId,
            positionName,
            profileId,
            memberName,
            message: res.message,
            details: res.details ?? [],
          });
          return;
        }
        setNotice({ type: 'error', text: res.message });
        return;
      }

      setConflictModal(null);
      setSelectedProfileByPos((prev) => ({ ...prev, [positionId]: '' }));
      setNotice({
        type: 'success',
        text: allowConflictOverride
          ? `Assigned ${memberName} to ${positionName} with conflict override.`
          : `Assigned ${memberName} to ${positionName}.`,
      });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function removeAssignment(assignmentId: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/assignments/${assignmentId}`,
        deleteResourceResponseSchema,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setNotice({ type: 'success', text: 'Removed from roster.' });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function respondAssignment(
    assignmentId: string,
    status: 'confirmed' | 'declined',
    reason?: string,
  ) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/assignments/${assignmentId}/respond`,
        assignmentResponseSchema,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            status,
            ...(status === 'declined' ? { declineReason: reason } : {}),
          }),
        },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setDeclineTarget(null);
      setDeclineReason('');
      setNotice({
        type: 'success',
        text:
          status === 'confirmed'
            ? 'Slot confirmed!'
            : 'Slot declined and reason recorded.',
      });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function submitSwapRequest() {
    if (!swapTarget || !swapPeerId) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch('/api/v1/swaps', swapResponseSchema, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          assignmentId: swapTarget.id,
          targetProfileId: swapPeerId,
          reason: swapReason.trim() || null,
        }),
      });
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setSwapTarget(null);
      setSwapPeerId('');
      setSwapReason('');
      setNotice({
        type: 'success',
        text: 'Swap request sent! Waiting for teammate confirmation.',
      });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function sendTeamReminder() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/services/${serviceId}/notify`,
        sendServiceNotifyResponseSchema,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            channels: ['in_app', 'push', 'email'],
          }),
        },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setNotice({
        type: 'success',
        text: `Reminder queued for ${res.data.recipientsCount} assigned volunteer(s).`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function togglePublish() {
    if (!detail) return;
    const nextStatus =
      detail.service.status === 'published' ? 'draft' : 'published';
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/services/${serviceId}`,
        serviceSummaryResponseSchema,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setNotice({
        type: 'success',
        text: `Service marked as ${nextStatus}.`,
      });
      await loadAll({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  if (loadState === 'loading') {
    return (
      <div className="flex flex-col gap-5" aria-label="Loading service roster">
        <div className="h-32 animate-pulse rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)]" />
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-64 animate-pulse rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (loadState === 'not_found' || loadState === 'forbidden') {
    return (
      <div
        role="alert"
        className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center"
      >
        <h1 className="text-lg font-bold">
          {loadState === 'forbidden'
            ? 'Access Restricted'
            : 'Service Not Found'}
        </h1>
        <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
          {loadError ??
            'Service not found or you do not have access to this draft.'}
        </p>
        <Link
          href="/services"
          className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] md:min-h-10"
        >
          Back to Services
        </Link>
      </div>
    );
  }

  if (loadState === 'error' || !detail) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-xl border border-red-600/40 bg-red-500/10 p-6 text-sm text-[var(--tacc-danger-text)]"
      >
        <p className="font-semibold">
          {loadError ?? 'Unable to load service roster.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex min-h-11 items-center rounded-lg border border-current px-4 py-2 text-sm font-semibold hover:bg-red-500/10 md:min-h-9"
          >
            Retry
          </button>
          <Link
            href="/services"
            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-4 py-2 text-sm font-medium text-[var(--tacc-text)] md:min-h-9"
          >
            Back to Services
          </Link>
        </div>
      </div>
    );
  }

  const canPublishService = actor
    ? actor.role === 'ministry_admin' ||
      actor.ledTeamIds.some((teamId) =>
        can(actor, 'service:publish', { teamId }),
      )
    : false;
  const canSendReminder = actor
    ? actor.role === 'ministry_admin' ||
      actor.ledTeamIds.some((teamId) =>
        can(actor, 'notification:send_service', { teamId }),
      )
    : false;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/services"
          className="inline-flex min-h-11 items-center text-xs font-medium text-[var(--tacc-text-muted)] hover:text-[var(--tacc-accent-text)] md:min-h-8"
        >
          ← Back to Services
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {canSendReminder && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendTeamReminder()}
              className="inline-flex min-h-11 items-center rounded-lg border border-emerald-600/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-500/20 disabled:opacity-50 md:min-h-9 dark:border-emerald-400/40 dark:text-emerald-300"
            >
              Send Reminder
            </button>
          )}
          <Link
            href={`/services/${serviceId}/print`}
            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 py-1.5 text-xs font-semibold hover:border-[#F15A24] md:min-h-9"
          >
            Print / PDF
          </Link>
          <ShareLineupButton serviceId={serviceId} />
          {canPublishService && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void togglePublish()}
              className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 py-1.5 text-xs font-semibold hover:border-[#F15A24] disabled:opacity-50 md:min-h-9"
            >
              {detail.service.status === 'published'
                ? 'Revert to Draft'
                : 'Publish Service'}
            </button>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-[var(--tacc-amber-text)] uppercase tabular-nums">
                {detail.service.serviceDate} · {detail.service.startTime}
                {detail.service.endTime ? ` – ${detail.service.endTime}` : ''}
              </span>
              <span
                className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${
                  detail.service.status === 'published'
                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                    : 'bg-[#FBB03B]/20 text-[var(--tacc-amber-text)]'
                }`}
              >
                {detail.service.status}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold">{detail.service.title}</h1>
            <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
              {detail.service.location}
              {detail.service.themeNotes
                ? ` · ${detail.service.themeNotes}`
                : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs tabular-nums">
            <span className="rounded-lg bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
              {detail.service.assignmentCounts.confirmed} Confirmed
            </span>
            <span className="rounded-lg bg-[#FBB03B]/20 px-3 py-1.5 font-semibold text-[var(--tacc-amber-text)]">
              {detail.service.assignmentCounts.pending} Pending
            </span>
            {detail.conflictsCount > 0 && (
              <span className="rounded-lg bg-red-500/15 px-3 py-1.5 font-semibold text-[var(--tacc-danger-text)]">
                {detail.conflictsCount} Conflict Warning(s)
              </span>
            )}
          </div>
        </div>
        {detail.service.rehearsalAt && (
          <p className="mt-3 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-3 py-2 text-xs text-[var(--tacc-text-muted)]">
            Rehearsal:{' '}
            <strong className="text-[var(--tacc-text)]">
              {new Date(detail.service.rehearsalAt).toLocaleString()}
            </strong>
            {detail.service.rehearsalNotes
              ? ` — ${detail.service.rehearsalNotes}`
              : ''}
          </p>
        )}
      </section>

      {partialWarning && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FBB03B]/50 bg-[#FBB03B]/15 px-4 py-2.5 text-xs font-medium text-[var(--tacc-amber-text)]"
        >
          <span>{partialWarning}</span>
          <button
            type="button"
            onClick={() => void loadAll({ silent: true })}
            className="font-semibold underline"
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

      <div
        role="tablist"
        aria-label="Service workspace views"
        className="flex gap-2 border-b border-[var(--tacc-border)] pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'roster'}
          onClick={() => setActiveTab('roster')}
          className={`inline-flex min-h-11 items-center rounded-lg px-4 py-2 text-sm font-semibold transition md:min-h-10 ${
            activeTab === 'roster'
              ? 'bg-[#F15A24] text-[#121214]'
              : 'border border-[var(--tacc-border)] bg-[var(--tacc-surface)] text-[var(--tacc-text-muted)]'
          }`}
        >
          Roster Matrix
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ros'}
          onClick={() => setActiveTab('ros')}
          className={`inline-flex min-h-11 items-center rounded-lg px-4 py-2 text-sm font-semibold transition md:min-h-10 ${
            activeTab === 'ros'
              ? 'bg-[#F15A24] text-[#121214]'
              : 'border border-[var(--tacc-border)] bg-[var(--tacc-surface)] text-[var(--tacc-text-muted)]'
          }`}
        >
          Run-of-Show
        </button>
      </div>

      {activeTab === 'ros' ? (
        <RunOfShowTab serviceId={serviceId} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {teams.map((team) => {
            const canManageTeam = actor
              ? can(actor, 'assignment:manage', { teamId: team.id })
              : false;

            return (
              <section
                key={team.id}
                className="flex min-w-0 flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold">{team.name}</h2>
                  <span className="text-xs font-semibold text-[var(--tacc-text-muted)] uppercase">
                    {canManageTeam ? 'Manage Roster' : 'View Only'}
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  {team.positions.map((pos) => {
                    const posAssignments = detail.assignments.filter(
                      (a) => a.positionId === pos.id,
                    );
                    const taggedMembers = members.filter((m) =>
                      m.positions.some((p) => p.positionId === pos.id),
                    );
                    const otherMembers = members.filter(
                      (m) => !m.positions.some((p) => p.positionId === pos.id),
                    );

                    return (
                      <div
                        key={pos.id}
                        className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/50 p-3"
                      >
                        <p className="text-xs font-semibold">
                          <span className="text-[var(--tacc-amber-text)]">
                            {pos.category}:
                          </span>{' '}
                          {pos.name}
                        </p>

                        {posAssignments.length > 0 && (
                          <ul className="mt-2 flex flex-col gap-2">
                            {posAssignments.map((asn) => {
                              const isMine = asn.profileId === me?.profile.id;
                              return (
                                <li
                                  key={asn.id}
                                  className="rounded-md border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-2.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-semibold">
                                      {asn.memberName}
                                    </span>
                                    <div className="flex items-center gap-1">
                                      {asn.conflictOverride && (
                                        <span className="rounded bg-[#FBB03B]/20 px-1.5 py-0.5 text-xs font-semibold text-[var(--tacc-amber-text)]">
                                          Override
                                        </span>
                                      )}
                                      <span
                                        className={`rounded px-1.5 py-0.5 text-xs font-semibold uppercase ${
                                          asn.status === 'confirmed'
                                            ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                            : asn.status === 'declined'
                                              ? 'bg-red-500/15 text-[var(--tacc-danger-text)]'
                                              : 'bg-[#FBB03B]/20 text-[var(--tacc-amber-text)]'
                                        }`}
                                      >
                                        {asn.status}
                                      </span>
                                    </div>
                                  </div>
                                  {asn.declineReason && (
                                    <p className="mt-1 text-xs text-[var(--tacc-danger-text)]">
                                      Reason: {asn.declineReason}
                                    </p>
                                  )}
                                  {asn.conflicts.length > 0 && (
                                    <p className="mt-1 text-xs text-[var(--tacc-amber-text)]">
                                      Warning: {asn.conflicts[0]?.message}
                                    </p>
                                  )}
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {isMine && asn.status !== 'confirmed' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          void respondAssignment(
                                            asn.id,
                                            'confirmed',
                                          )
                                        }
                                        className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                      >
                                        Confirm
                                      </button>
                                    )}
                                    {isMine && asn.status !== 'declined' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => {
                                          setDeclineTarget(asn);
                                          setDeclineReason('');
                                        }}
                                        className="rounded border border-red-600/40 px-2.5 py-1 text-xs font-semibold text-[var(--tacc-danger-text)] disabled:opacity-50"
                                      >
                                        Decline
                                      </button>
                                    )}
                                    {isMine &&
                                      asn.status !== 'declined' &&
                                      asn.status !== 'swap_requested' && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => {
                                            setSwapTarget(asn);
                                            setSwapPeerId('');
                                            setSwapReason('');
                                          }}
                                          className="rounded border border-[#FBB03B]/50 px-2.5 py-1 text-xs font-semibold text-[var(--tacc-amber-text)] disabled:opacity-50"
                                        >
                                          Request Swap
                                        </button>
                                      )}
                                    {canManageTeam && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          void removeAssignment(asn.id)
                                        }
                                        className="ml-auto text-xs text-[var(--tacc-text-muted)] hover:text-[var(--tacc-danger-text)] disabled:opacity-50"
                                      >
                                        Remove
                                      </button>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}

                        {canManageTeam && (
                          <div className="mt-2 flex gap-1.5">
                            <select
                              aria-label={`Assign volunteer to ${pos.name}`}
                              value={selectedProfileByPos[pos.id] ?? ''}
                              onChange={(e) =>
                                setSelectedProfileByPos((prev) => ({
                                  ...prev,
                                  [pos.id]: e.target.value,
                                }))
                              }
                              className="min-h-11 min-w-0 flex-1 rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-2 text-base md:min-h-8 md:text-xs"
                            >
                              <option value="">Select volunteer...</option>
                              {taggedMembers.length > 0 && (
                                <optgroup label="Tagged for this role">
                                  {taggedMembers.map((m) => (
                                    <option
                                      key={m.profile.id}
                                      value={m.profile.id}
                                    >
                                      {m.profile.fullName}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                              {otherMembers.length > 0 && (
                                <optgroup label="Other active volunteers">
                                  {otherMembers.map((m) => (
                                    <option
                                      key={m.profile.id}
                                      value={m.profile.id}
                                    >
                                      {m.profile.fullName}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                            </select>
                            <button
                              type="button"
                              disabled={busy || !selectedProfileByPos[pos.id]}
                              onClick={() =>
                                void assignVolunteer(
                                  pos.id,
                                  pos.name,
                                  selectedProfileByPos[pos.id] ?? '',
                                )
                              }
                              className="inline-flex min-h-11 items-center rounded bg-[#F15A24] px-3 text-xs font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-40 md:min-h-8"
                            >
                              Add
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Conflict Warning Override Modal */}
      {conflictModal && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="conflict-modal-title"
          onClick={() => setConflictModal(null)}
        >
          <div
            ref={conflictDialogRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#FBB03B]/50 bg-[var(--tacc-surface)] p-6"
          >
            <span className="inline-flex rounded-full bg-[#FBB03B]/20 px-2.5 py-0.5 text-xs font-semibold text-[var(--tacc-amber-text)]">
              Conflict Warning
            </span>
            <h3 id="conflict-modal-title" className="mt-3 text-lg font-bold">
              {conflictModal.memberName} → {conflictModal.positionName}
            </h3>
            <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
              {conflictModal.message}
            </p>
            {conflictModal.details.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1.5 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] p-3 text-xs">
                {conflictModal.details.map((d, idx) => (
                  <li key={`${d.code}-${idx}`}>{d.message}</li>
                ))}
              </ul>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConflictModal(null)}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm md:min-h-10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void assignVolunteer(
                    conflictModal.positionId,
                    conflictModal.positionName,
                    conflictModal.profileId,
                    true,
                  )
                }
                className="inline-flex min-h-11 items-center rounded-lg bg-[#FBB03B] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#F15A24] disabled:opacity-50 md:min-h-10"
              >
                Assign Anyway (Override)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Decline Reason Modal */}
      {declineTarget && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="decline-modal-title"
          onClick={() => setDeclineTarget(null)}
        >
          <div
            ref={declineDialogRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6"
          >
            <h3 id="decline-modal-title" className="text-lg font-bold">
              Decline {declineTarget.positionName}
            </h3>
            <p className="mt-1 text-xs text-[var(--tacc-text-muted)]">
              Let your Team Lead know why you can&apos;t serve for this slot.
            </p>
            <textarea
              ref={declineTextareaRef}
              rows={3}
              maxLength={300}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="e.g., Out of town / Work shift conflict"
              className="mt-4 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-base md:text-sm"
            />
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeclineTarget(null)}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm md:min-h-10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || declineReason.trim().length < 3}
                onClick={() =>
                  void respondAssignment(
                    declineTarget.id,
                    'declined',
                    declineReason.trim(),
                  )
                }
                className="inline-flex min-h-11 items-center rounded-lg bg-[#B91C1C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50 md:min-h-10"
              >
                Submit Decline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Request Swap Modal */}
      {swapTarget && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="swap-modal-title"
          onClick={() => setSwapTarget(null)}
        >
          <div
            ref={swapDialogRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6"
          >
            <h3 id="swap-modal-title" className="text-lg font-bold">
              Request Swap — {swapTarget.positionName}
            </h3>
            <p className="mt-1 text-xs text-[var(--tacc-text-muted)]">
              Pick a teammate to cover this slot. Once they accept, your Team
              Lead reviews and approves the swap.
            </p>
            <label className="mt-4 flex flex-col gap-1 text-xs font-medium">
              Eligible Teammate
              <select
                ref={swapSelectRef}
                value={swapPeerId}
                onChange={(e) => setSwapPeerId(e.target.value)}
                className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
              >
                <option value="">Choose a teammate...</option>
                {members
                  .filter((m) => m.profile.id !== me?.profile.id)
                  .map((m) => (
                    <option key={m.profile.id} value={m.profile.id}>
                      {m.profile.fullName}
                      {m.positions.some(
                        (p) => p.positionId === swapTarget.positionId,
                      )
                        ? ' ★ (Same role)'
                        : ''}
                    </option>
                  ))}
              </select>
            </label>
            <label className="mt-3 flex flex-col gap-1 text-xs font-medium">
              Reason (Optional)
              <textarea
                rows={2}
                maxLength={300}
                value={swapReason}
                onChange={(e) => setSwapReason(e.target.value)}
                placeholder="e.g., Family event / Schedule overlap"
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-base md:text-sm"
              />
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm md:min-h-10"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !swapPeerId}
                onClick={() => void submitSwapRequest()}
                className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50 md:min-h-10"
              >
                Send Swap Request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
