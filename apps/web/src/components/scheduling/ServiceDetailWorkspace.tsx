'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  can,
  membersListResponseSchema,
  serviceDetailResponseSchema,
  teamsListResponseSchema,
  type ApiErrorDetail,
  type MemberDirectoryItem,
  type ServiceAssignment,
  type ServiceDetail,
  type TeamWithPositions,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { RunOfShowTab } from '@/components/run-of-show/RunOfShowTab';
import { loadOfflineSnapshot } from '@/lib/offline/db';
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
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    setLoading(true);
    try {
      const [svcRes, teamsRes, membersRes] = await Promise.all([
        fetch(`/api/v1/services/${serviceId}`, { cache: 'no-store' }),
        fetch('/api/v1/teams', { cache: 'no-store' }),
        fetch('/api/v1/members', { cache: 'no-store' }),
      ]);

      if (svcRes.ok) {
        const parsedSvc = serviceDetailResponseSchema.parse(await svcRes.json());
        setDetail(parsedSvc.data);
      } else {
        setDetail(null);
      }
      if (teamsRes.ok) {
        setTeams(teamsListResponseSchema.parse(await teamsRes.json()).data);
      }
      if (membersRes.ok) {
        const activeMembers = membersListResponseSchema
          .parse(await membersRes.json())
          .data.items.filter((m) => m.profile.status === 'active');
        setMembers(activeMembers);
      }
    } catch {
      const cached = await loadOfflineSnapshot();
      const cachedSvc = cached?.services.find((s) => s.service.id === serviceId);
      if (cachedSvc) {
        setDetail(cachedSvc);
        setNotice({
          type: 'success',
          text: 'Showing cached offline service roster.',
        });
      } else {
        setNotice({ type: 'error', text: 'Unable to load service roster.' });
      }
    } finally {
      setLoading(false);
    }
  }, [actor, serviceId]);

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

      const res = await fetch(`/api/v1/services/${serviceId}/assignments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          positionId,
          profileId,
          allowConflictOverride,
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { code: string; message: string; details?: ApiErrorDetail[] };
      };

      if (
        res.status === 409 &&
        (body.error?.code === 'CONFLICT_DOUBLE_BOOKED' ||
          body.error?.code === 'CONFLICT_BLOCKOUT_DATE')
      ) {
        setConflictModal({
          positionId,
          positionName,
          profileId,
          memberName,
          message: body.error.message,
          details: body.error.details ?? [],
        });
        return;
      }

      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not assign volunteer.',
        });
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
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function removeAssignment(assignmentId: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/assignments/${assignmentId}`, {
        method: 'DELETE',
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Failed to remove assignment.',
        });
        return;
      }
      setNotice({ type: 'success', text: 'Removed from roster.' });
      await loadAll();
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
    try {
      const res = await fetch(`/api/v1/assignments/${assignmentId}/respond`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          status,
          ...(status === 'declined' ? { declineReason: reason } : {}),
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not update response.',
        });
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
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function submitSwapRequest() {
    if (!swapTarget || !swapPeerId) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/swaps', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          assignmentId: swapTarget.id,
          targetProfileId: swapPeerId,
          reason: swapReason.trim() || null,
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not send swap request.',
        });
        return;
      }
      setSwapTarget(null);
      setSwapPeerId('');
      setSwapReason('');
      setNotice({
        type: 'success',
        text: 'Swap request sent! Waiting for teammate confirmation.',
      });
      await loadAll();
    } finally {
      setBusy(false);
    }
  }

  async function sendTeamReminder() {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/services/${serviceId}/notify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          channels: ['in_app', 'push', 'email'],
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        data?: { recipientsCount: number };
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not send reminder.',
        });
        return;
      }
      setNotice({
        type: 'success',
        text: `Reminder queued for ${body.data?.recipientsCount ?? 0} assigned volunteer(s).`,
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
    try {
      const res = await fetch(`/api/v1/services/${serviceId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) {
        setNotice({
          type: 'success',
          text: `Service marked as ${nextStatus}.`,
        });
        await loadAll();
      }
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-sm text-[var(--tacc-text-muted)]">
        Loading service roster...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center">
        <p className="text-sm text-[var(--tacc-text-muted)]">
          Service not found or you do not have access to this draft.
        </p>
        <Link
          href="/services"
          className="mt-4 inline-flex rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214]"
        >
          Back to Services
        </Link>
      </div>
    );
  }

  const canEditService = actor ? can(actor, 'service:edit') : false;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/services"
          className="text-xs font-medium text-[var(--tacc-text-muted)] hover:text-[#F15A24]"
        >
          ← Back to Services
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {canEditService && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendTeamReminder()}
              className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20"
            >
              Send Reminder
            </button>
          )}
          <Link
            href={`/services/${serviceId}/print`}
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 py-1.5 text-xs font-semibold hover:border-[#F15A24]"
          >
            Print / PDF
          </Link>
          <ShareLineupButton serviceId={serviceId} />
          {canEditService && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void togglePublish()}
              className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 py-1.5 text-xs font-semibold hover:border-[#F15A24]"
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
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
                {detail.service.serviceDate} · {detail.service.startTime}
                {detail.service.endTime ? ` – ${detail.service.endTime}` : ''}
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                  detail.service.status === 'published'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-[#FBB03B]/15 text-[#FBB03B]'
                }`}
              >
                {detail.service.status}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold">{detail.service.title}</h1>
            <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
              {detail.service.location}
              {detail.service.themeNotes ? ` · ${detail.service.themeNotes}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-400">
              {detail.service.assignmentCounts.confirmed} Confirmed
            </span>
            <span className="rounded-lg bg-[#FBB03B]/15 px-3 py-1.5 font-semibold text-[#FBB03B]">
              {detail.service.assignmentCounts.pending} Pending
            </span>
            {detail.conflictsCount > 0 && (
              <span className="rounded-lg bg-[#E52521]/15 px-3 py-1.5 font-semibold text-[#E52521]">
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

      <div className="flex gap-2 border-b border-[var(--tacc-border)] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('roster')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'roster'
              ? 'bg-[#F15A24] text-[#121214]'
              : 'border border-[var(--tacc-border)] bg-[var(--tacc-surface)] text-[var(--tacc-text-muted)]'
          }`}
        >
          Roster Matrix
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ros')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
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
              className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold">{team.name}</h2>
                <span className="text-[10px] font-semibold text-[var(--tacc-text-muted)] uppercase">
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
                        <span className="text-[#FBB03B]">{pos.category}:</span>{' '}
                        {pos.name}
                      </p>

                      {posAssignments.length > 0 && (
                        <ul className="mt-2 flex flex-col gap-2">
                          {posAssignments.map((asn) => {
                            const isMine = asn.profileId === me?.profile.id;
                            return (
                              <li
                                key={asn.id}
                                className="rounded-md border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-2 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold">
                                    {asn.memberName}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    {asn.conflictOverride && (
                                      <span className="rounded bg-[#FBB03B]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FBB03B]">
                                        Override
                                      </span>
                                    )}
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                        asn.status === 'confirmed'
                                          ? 'bg-emerald-500/15 text-emerald-400'
                                          : asn.status === 'declined'
                                            ? 'bg-[#E52521]/15 text-[#E52521]'
                                            : 'bg-[#FBB03B]/15 text-[#FBB03B]'
                                      }`}
                                    >
                                      {asn.status}
                                    </span>
                                  </div>
                                </div>
                                {asn.declineReason && (
                                  <p className="mt-1 text-[11px] text-[#E52521]">
                                    Reason: {asn.declineReason}
                                  </p>
                                )}
                                {asn.conflicts.length > 0 && (
                                  <p className="mt-1 text-[11px] text-[#FBB03B]">
                                    ⚠ {asn.conflicts[0]?.message}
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
                                      className="rounded bg-emerald-500 px-2 py-0.5 text-[11px] font-semibold text-[#121214]"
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
                                      className="rounded border border-[#E52521]/40 px-2 py-0.5 text-[11px] font-semibold text-[#E52521]"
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
                                        className="rounded border border-[#FBB03B]/40 px-2 py-0.5 text-[11px] font-semibold text-[#FBB03B]"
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
                                      className="ml-auto text-[11px] text-[var(--tacc-text-muted)] hover:text-[#E52521]"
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
                            className="min-w-0 flex-1 rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-2 py-1 text-xs"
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
                            className="rounded bg-[#F15A24] px-2.5 py-1 text-xs font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-40"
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
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#FBB03B]/50 bg-[var(--tacc-surface)] p-6">
            <span className="inline-flex rounded-full bg-[#FBB03B]/15 px-2.5 py-0.5 text-xs font-semibold text-[#FBB03B]">
              Conflict Warning
            </span>
            <h3 className="mt-3 text-lg font-bold">
              {conflictModal.memberName} → {conflictModal.positionName}
            </h3>
            <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
              {conflictModal.message}
            </p>
            {conflictModal.details.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1.5 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] p-3 text-xs">
                {conflictModal.details.map((d, idx) => (
                  <li key={`${d.code}-${idx}`}>⚠ {d.message}</li>
                ))}
              </ul>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConflictModal(null)}
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm"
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
                className="rounded-lg bg-[#FBB03B] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#F15A24]"
              >
                Assign Anyway (Override)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Decline Reason Modal */}
      {declineTarget && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
            <h3 className="text-lg font-bold">
              Decline {declineTarget.positionName}
            </h3>
            <p className="mt-1 text-xs text-[var(--tacc-text-muted)]">
              Let your Team Lead know why you can&apos;t serve for this slot.
            </p>
            <textarea
              rows={3}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="e.g., Out of town / Work shift conflict"
              className="mt-4 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
            />
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeclineTarget(null)}
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm"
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
                className="rounded-lg bg-[#E52521] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                Submit Decline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Request Swap Modal */}
      {swapTarget && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
            <h3 className="text-lg font-bold">
              Request Swap — {swapTarget.positionName}
            </h3>
            <p className="mt-1 text-xs text-[var(--tacc-text-muted)]">
              Pick a teammate to cover this slot. Once they accept, your Team
              Lead reviews and approves the swap.
            </p>
            <label className="mt-4 flex flex-col gap-1 text-xs font-medium">
              Eligible Teammate
              <select
                value={swapPeerId}
                onChange={(e) => setSwapPeerId(e.target.value)}
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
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
                value={swapReason}
                onChange={(e) => setSwapReason(e.target.value)}
                placeholder="e.g., Family event / Schedule overlap"
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
              />
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !swapPeerId}
                onClick={() => void submitSwapRequest()}
                className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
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
