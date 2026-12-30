'use client';

import { useState } from 'react';
import {
  can,
  type MemberDirectoryItem,
  type MinistryRole,
  type TeamWithPositions,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';

interface MembersTabProps {
  teams: TeamWithPositions[];
  members: MemberDirectoryItem[];
  onRefresh: () => Promise<void>;
  onNotice: (type: 'success' | 'error', text: string) => void;
}

export function MembersTab({
  teams,
  members,
  onRefresh,
  onNotice,
}: MembersTabProps) {
  const { actor, me, refreshMe } = useApp();
  const isAdmin = actor ? can(actor, 'member:manage_roles') : false;

  const [search, setSearch] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [editingMember, setEditingMember] = useState<MemberDirectoryItem | null>(
    null,
  );
  const [editMode, setEditMode] = useState<'positions' | 'role' | null>(null);
  const [draftPositions, setDraftPositions] = useState<string[]>([]);
  const [draftPrimary, setDraftPrimary] = useState<string | null>(null);
  const [draftRole, setDraftRole] = useState<MinistryRole>('member');
  const [draftLedTeams, setDraftLedTeams] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const canEditAnyTeam = Boolean(
    actor &&
      (actor.role === 'ministry_admin' ||
        (actor.role === 'team_lead' && actor.ledTeamIds.length > 0)),
  );

  const filtered = members.filter((member) => {
    if (statusFilter !== 'all' && member.profile.status !== statusFilter) {
      return false;
    }
    if (
      teamFilter &&
      !member.positions.some((p) => p.teamId === teamFilter) &&
      !member.ledTeamIds.includes(teamFilter)
    ) {
      return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        member.profile.fullName.toLowerCase().includes(q) ||
        member.profile.email.toLowerCase().includes(q)
      );
    }
    return true;
  });

  function openPositionsModal(member: MemberDirectoryItem) {
    setEditingMember(member);
    setEditMode('positions');
    const existingIds = member.positions.map((p) => p.positionId);
    setDraftPositions(existingIds);
    setDraftPrimary(member.positions.find((p) => p.isPrimary)?.positionId ?? null);
  }

  function openRoleModal(member: MemberDirectoryItem) {
    setEditingMember(member);
    setEditMode('role');
    setDraftRole(member.profile.role);
    setDraftLedTeams(member.ledTeamIds);
  }

  function closeModal() {
    setEditingMember(null);
    setEditMode(null);
  }

  async function savePositions() {
    if (!editingMember || !actor) return;
    setBusy(true);
    try {
      if (actor.role === 'ministry_admin') {
        const res = await fetch(
          `/api/v1/members/${editingMember.profile.id}/positions`,
          {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              positionIds: draftPositions,
              primaryPositionId: draftPrimary,
            }),
          },
        );
        const body = (await res.json()) as {
          ok: boolean;
          error?: { message: string };
        };
        if (!res.ok || !body.ok) {
          onNotice('error', body.error?.message ?? 'Failed to update positions.');
          return;
        }
      } else {
        // Team Lead: submit scoped update per led team to preserve other teams' positions
        for (const ledTeamId of actor.ledTeamIds) {
          const team = teams.find((t) => t.id === ledTeamId);
          if (!team) continue;
          const teamPosIds = new Set(team.positions.map((p) => p.id));
          const scopedIds = draftPositions.filter((pid) => teamPosIds.has(pid));
          const res = await fetch(
            `/api/v1/members/${editingMember.profile.id}/positions`,
            {
              method: 'PATCH',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                teamId: ledTeamId,
                positionIds: scopedIds,
              }),
            },
          );
          const body = (await res.json()) as {
            ok: boolean;
            error?: { message: string };
          };
          if (!res.ok || !body.ok) {
            onNotice(
              'error',
              body.error?.message ?? 'Failed to update team positions.',
            );
            return;
          }
        }
      }

      onNotice('success', `Updated positions for ${editingMember.profile.fullName}.`);
      closeModal();
      await onRefresh();
      if (editingMember.profile.id === me?.profile.id) {
        await refreshMe();
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveRoles() {
    if (!editingMember) return;
    if (draftRole === 'team_lead' && draftLedTeams.length === 0) {
      onNotice('error', 'Select at least one team for a Team Lead.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        `/api/v1/members/${editingMember.profile.id}/roles`,
        {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            role: draftRole,
            ledTeamIds: draftRole === 'team_lead' ? draftLedTeams : [],
          }),
        },
      );
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        onNotice('error', body.error?.message ?? 'Failed to update role.');
        return;
      }

      onNotice('success', `Updated role for ${editingMember.profile.fullName}.`);
      closeModal();
      await onRefresh();
      if (editingMember.profile.id === me?.profile.id) {
        await refreshMe();
      }
    } finally {
      setBusy(false);
    }
  }

  async function suspendMember(member: MemberDirectoryItem) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/members/${member.profile.id}/reject`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: 'Suspended from team directory' }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        onNotice('error', body.error?.message ?? 'Unable to suspend member.');
        return;
      }
      onNotice('success', `Suspended ${member.profile.fullName}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function reactivateMember(member: MemberDirectoryItem) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/members/${member.profile.id}/approve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        onNotice('error', body.error?.message ?? 'Unable to reactivate member.');
        return;
      }
      onNotice('success', `Reactivated ${member.profile.fullName}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or email..."
          className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 py-2 text-sm focus:border-[#F15A24] focus:outline-none"
        />
        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 py-2 text-sm focus:border-[#F15A24] focus:outline-none"
        >
          <option value="">All Teams</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
        {isAdmin && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 py-2 text-sm focus:border-[#F15A24] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="suspended">Suspended</option>
          </select>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {filtered.map((member) => {
          const isSelf = member.profile.id === me?.profile.id;
          return (
            <article
              key={member.profile.id}
              className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate font-semibold">
                    {member.profile.fullName}
                  </h3>
                  <p className="truncate text-xs text-[var(--tacc-text-muted)]">
                    {member.profile.email}
                  </p>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5">
                  <span className="rounded bg-[#F15A24]/15 px-2 py-0.5 text-[10px] font-semibold text-[#F15A24] uppercase">
                    {member.profile.role.replace('_', ' ')}
                  </span>
                  {member.profile.status !== 'active' && (
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        member.profile.status === 'pending_approval'
                          ? 'bg-[#FBB03B]/15 text-[#FBB03B]'
                          : 'bg-[#E52521]/15 text-[#E52521]'
                      }`}
                    >
                      {member.profile.status.replace('_', ' ')}
                    </span>
                  )}
                </div>
              </div>

              {member.ledTeamSlugs.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {member.ledTeamSlugs.map((slug) => (
                    <span
                      key={slug}
                      className="rounded border border-[#FBB03B]/40 bg-[#FBB03B]/10 px-2 py-0.5 text-[11px] font-medium text-[#FBB03B]"
                    >
                      Leads {slug}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {member.positions.length === 0 ? (
                  <span className="text-xs text-[var(--tacc-text-muted)]">
                    No positions tagged yet
                  </span>
                ) : (
                  member.positions.map((pos) => (
                    <span
                      key={pos.positionId}
                      className="rounded-md border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-0.5 text-xs"
                    >
                      {pos.category}: {pos.positionName}
                      {pos.isPrimary ? ' ★' : ''}
                    </span>
                  ))
                )}
              </div>

              {member.profile.status === 'suspended' &&
                member.profile.suspensionReason && (
                  <p className="rounded-lg border border-[#E52521]/25 bg-[#E52521]/5 px-2.5 py-1.5 text-xs text-[var(--tacc-text-muted)]">
                    <span className="font-semibold text-[#E52521]">
                      Suspended reason:
                    </span>{' '}
                    {member.profile.suspensionReason}
                  </p>
                )}

              {(canEditAnyTeam || isAdmin) && (
                <div className="mt-auto flex flex-wrap gap-2 border-t border-[var(--tacc-border)] pt-3">
                  {canEditAnyTeam && member.profile.status !== 'suspended' && (
                    <button
                      type="button"
                      onClick={() => openPositionsModal(member)}
                      className="rounded-lg border border-[var(--tacc-border)] px-3 py-1 text-xs font-medium hover:border-[#F15A24]"
                    >
                      Edit Positions
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openRoleModal(member)}
                      className="rounded-lg border border-[var(--tacc-border)] px-3 py-1 text-xs font-medium hover:border-[#FBB03B]"
                    >
                      Edit Role
                    </button>
                  )}
                  {isAdmin && !isSelf && member.profile.status === 'active' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void suspendMember(member)}
                      className="ml-auto rounded-lg border border-[#E52521]/40 px-3 py-1 text-xs font-medium text-[#E52521] hover:bg-[#E52521]/10 disabled:opacity-50"
                    >
                      Suspend
                    </button>
                  )}
                  {isAdmin &&
                    !isSelf &&
                    member.profile.status === 'suspended' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void reactivateMember(member)}
                        className="ml-auto inline-flex min-h-9 items-center rounded-lg border border-emerald-600/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/25 disabled:opacity-50 dark:text-emerald-300"
                      >
                        Reactivate
                      </button>
                    )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center text-sm text-[var(--tacc-text-muted)]">
          No volunteers match the current filters.
        </div>
      )}

      {/* Positions Editor Modal */}
      {editingMember && editMode === 'positions' && actor && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
            <h3 className="text-lg font-bold">
              Edit Positions — {editingMember.profile.fullName}
            </h3>
            <p className="mt-1 text-xs text-[var(--tacc-text-muted)]">
              {actor.role === 'ministry_admin'
                ? 'Toggle positions across all three teams and optionally mark a primary role.'
                : 'You can edit positions for the team(s) you lead. Other teams remain read-only.'}
            </p>

            <div className="mt-4 flex flex-col gap-4">
              {teams.map((team) => {
                const canEditTeam =
                  actor.role === 'ministry_admin' ||
                  actor.ledTeamIds.includes(team.id);
                return (
                  <div
                    key={team.id}
                    className={`rounded-xl border border-[var(--tacc-border)] p-4 ${
                      canEditTeam ? '' : 'opacity-65'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-semibold">{team.name}</span>
                      <span className="text-[10px] font-semibold text-[var(--tacc-text-muted)] uppercase">
                        {canEditTeam ? 'Editable' : 'Read Only'}
                      </span>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {team.positions
                        .filter((p) => p.isActive)
                        .map((pos) => {
                          const checked = draftPositions.includes(pos.id);
                          return (
                            <label
                              key={pos.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-2.5 py-1.5 text-xs"
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  disabled={!canEditTeam}
                                  checked={checked}
                                  onChange={() => {
                                    setDraftPositions((prev) =>
                                      prev.includes(pos.id)
                                        ? prev.filter((id) => id !== pos.id)
                                        : [...prev, pos.id],
                                    );
                                  }}
                                />
                                <span>
                                  {pos.category}: {pos.name}
                                </span>
                              </span>
                              {actor.role === 'ministry_admin' && checked && (
                                <button
                                  type="button"
                                  onClick={() => setDraftPrimary(pos.id)}
                                  className={`text-[10px] font-bold ${
                                    draftPrimary === pos.id
                                      ? 'text-[#FBB03B]'
                                      : 'text-[var(--tacc-text-muted)]'
                                  }`}
                                >
                                  {draftPrimary === pos.id ? '★' : '☆'}
                                </button>
                              )}
                            </label>
                          );
                        })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void savePositions()}
                className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
              >
                Save Positions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Role Editor Modal */}
      {editingMember && editMode === 'role' && isAdmin && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
            <h3 className="text-lg font-bold">
              Edit Role — {editingMember.profile.fullName}
            </h3>

            <label className="mt-4 flex flex-col gap-1 text-xs font-medium">
              Ministry Role
              <select
                value={draftRole}
                onChange={(e) => setDraftRole(e.target.value as MinistryRole)}
                className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
              >
                <option value="member">Member</option>
                <option value="team_lead">Team Lead</option>
                <option value="ministry_admin">Ministry Admin</option>
              </select>
            </label>

            {draftRole === 'team_lead' && (
              <div className="mt-4 flex flex-col gap-2">
                <p className="text-xs font-medium text-[var(--tacc-text-muted)]">
                  Assigned Led Team(s)
                </p>
                {teams.map((team) => (
                  <label
                    key={team.id}
                    className="flex items-center gap-2 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-3 py-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={draftLedTeams.includes(team.id)}
                      onChange={() => {
                        setDraftLedTeams((prev) =>
                          prev.includes(team.id)
                            ? prev.filter((id) => id !== team.id)
                            : [...prev, team.id],
                        );
                      }}
                    />
                    <span>{team.name}</span>
                  </label>
                ))}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveRoles()}
                className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
              >
                Save Role
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
