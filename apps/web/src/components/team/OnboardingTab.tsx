'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import type {
  Invite,
  MemberDirectoryItem,
  MinistryRole,
  TeamWithPositions,
} from '@paw/shared';

interface OnboardingTabProps {
  teams: TeamWithPositions[];
  pendingMembers: MemberDirectoryItem[];
  invites: Invite[];
  onRefresh: () => Promise<void>;
  onNotice: (type: 'success' | 'error', text: string) => void;
}

export function OnboardingTab({
  teams,
  pendingMembers,
  invites,
  onRefresh,
  onNotice,
}: OnboardingTabProps) {
  const [selectedPositions, setSelectedPositions] = useState<
    Record<string, string[]>
  >({});
  const [email, setEmail] = useState('');
  const [assignedRole, setAssignedRole] = useState<MinistryRole>('member');
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const allActivePositions = teams.flatMap((team) =>
    team.positions
      .filter((p) => p.isActive)
      .map((p) => ({ ...p, teamName: team.name })),
  );

  async function approve(member: MemberDirectoryItem) {
    setBusy(true);
    try {
      const positionIds = selectedPositions[member.profile.id] ?? [];
      const res = await fetch(`/api/v1/members/${member.profile.id}/approve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ positionIds }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        onNotice('error', body.error?.message ?? 'Approval failed.');
        return;
      }
      onNotice('success', `Approved ${member.profile.fullName}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function reject(member: MemberDirectoryItem) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/members/${member.profile.id}/reject`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: 'Declined during onboarding review' }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        onNotice('error', body.error?.message ?? 'Action failed.');
        return;
      }
      onNotice('success', `Suspended ${member.profile.fullName}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function createInvite(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/v1/invites', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: email.trim() ? email.trim() : null,
          assignedRole,
          expiresInDays,
          notes: notes.trim() ? notes.trim() : null,
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        onNotice('error', body.error?.message ?? 'Failed to create invite.');
        return;
      }
      setEmail('');
      setNotes('');
      onNotice('success', 'Created shareable invite link.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function revokeInvite(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/invites/${id}`, { method: 'DELETE' });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        onNotice('error', body.error?.message ?? 'Failed to revoke invite.');
        return;
      }
      onNotice('success', 'Revoked invite link.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function copyInviteUrl(path: string) {
    const url =
      typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(url);
      onNotice('success', `Copied invite link: ${path}`);
    } catch {
      onNotice('error', 'Clipboard unavailable. Copy the link manually.');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold">Pending Approval Queue</h3>
          <span className="rounded-full bg-[#FBB03B]/15 px-2.5 py-0.5 text-xs font-semibold text-[#FBB03B]">
            {pendingMembers.length} pending
          </span>
        </div>

        {pendingMembers.length === 0 ? (
          <p className="text-sm text-[var(--tacc-text-muted)]">
            No pending volunteers waiting for approval.
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {pendingMembers.map((member) => {
              const chosen = selectedPositions[member.profile.id] ?? [];
              return (
                <div
                  key={member.profile.id}
                  className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">{member.profile.fullName}</p>
                      <p className="text-xs text-[var(--tacc-text-muted)]">
                        {member.profile.email}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void approve(member)}
                        className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-[#121214] hover:bg-emerald-400 disabled:opacity-50"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void reject(member)}
                        className="rounded-lg border border-[#E52521]/40 px-3 py-1.5 text-xs font-semibold text-[#E52521] hover:bg-[#E52521]/10 disabled:opacity-50"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 text-[11px] font-medium text-[var(--tacc-text-muted)]">
                    Optional initial positions:
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {allActivePositions.map((pos) => {
                      const active = chosen.includes(pos.id);
                      return (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => {
                            setSelectedPositions((prev) => {
                              const current = prev[member.profile.id] ?? [];
                              const next = current.includes(pos.id)
                                ? current.filter((id) => id !== pos.id)
                                : [...current, pos.id];
                              return { ...prev, [member.profile.id]: next };
                            });
                          }}
                          className={`rounded-md border px-2 py-0.5 text-[11px] transition ${
                            active
                              ? 'border-[#F15A24] bg-[#F15A24]/15 text-[#F15A24]'
                              : 'border-[var(--tacc-border)] bg-[var(--tacc-surface)] text-[var(--tacc-text-muted)]'
                          }`}
                        >
                          {pos.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
        <h3 className="text-base font-bold">Invite Links</h3>
        <form
          onSubmit={(e) => void createInvite(e)}
          className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Restrict email (optional)"
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          />
          <select
            value={assignedRole}
            onChange={(e) => setAssignedRole(e.target.value as MinistryRole)}
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          >
            <option value="member">Member</option>
            <option value="team_lead">Team Lead</option>
            <option value="ministry_admin">Ministry Admin</option>
          </select>
          <input
            type="number"
            min={1}
            max={30}
            value={expiresInDays}
            onChange={(e) => setExpiresInDays(Number(e.target.value))}
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
          >
            Generate Invite
          </button>
        </form>

        <div className="mt-4 flex flex-col gap-2">
          {invites.map((invite) => (
            <div
              key={invite.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/50 px-3 py-2.5 text-sm"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="text-xs font-semibold text-[#FBB03B]">
                    {invite.inviteUrl}
                  </code>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      invite.status === 'active'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-[var(--tacc-border)] text-[var(--tacc-text-muted)]'
                    }`}
                  >
                    {invite.status}
                  </span>
                  <span className="text-[11px] text-[var(--tacc-text-muted)]">
                    Role: {invite.assignedRole.replace('_', ' ')}
                  </span>
                </div>
                {invite.notes && (
                  <p className="mt-0.5 text-xs text-[var(--tacc-text-muted)]">
                    {invite.notes}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <Link
                  href={invite.inviteUrl}
                  className="rounded border border-[var(--tacc-border)] px-2.5 py-1 hover:border-[#F15A24]"
                >
                  Open
                </Link>
                <button
                  type="button"
                  onClick={() => void copyInviteUrl(invite.inviteUrl)}
                  className="rounded border border-[var(--tacc-border)] px-2.5 py-1 hover:border-[#F15A24]"
                >
                  Copy
                </button>
                {invite.status !== 'used' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void revokeInvite(invite.id)}
                    className="rounded border border-[#E52521]/40 px-2.5 py-1 text-[#E52521] hover:bg-[#E52521]/10"
                  >
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
