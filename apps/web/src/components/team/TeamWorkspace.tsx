'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  can,
  invitesListResponseSchema,
  membersListResponseSchema,
  teamsListResponseSchema,
  type Invite,
  type MemberDirectoryItem,
  type TeamWithPositions,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { MembersTab } from './MembersTab';
import { OnboardingTab } from './OnboardingTab';
import { PositionsTab } from './PositionsTab';

type TabKey = 'members' | 'positions' | 'onboarding';

export function TeamWorkspace() {
  const { actor, me } = useApp();
  const isAdmin = actor ? can(actor, 'member:approve') : false;

  const [tab, setTab] = useState<TabKey>('members');
  const [teams, setTeams] = useState<TeamWithPositions[]>([]);
  const [members, setMembers] = useState<MemberDirectoryItem[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    setLoading(true);
    try {
      const teamsUrl =
        actor.role === 'ministry_admin'
          ? '/api/v1/teams?includeArchived=true'
          : '/api/v1/teams';

      const [teamsRes, membersRes] = await Promise.all([
        fetch(teamsUrl, { cache: 'no-store' }),
        fetch('/api/v1/members', { cache: 'no-store' }),
      ]);

      if (teamsRes.ok) {
        const parsedTeams = teamsListResponseSchema.parse(await teamsRes.json());
        setTeams(parsedTeams.data);
      }
      if (membersRes.ok) {
        const parsedMembers = membersListResponseSchema.parse(
          await membersRes.json(),
        );
        setMembers(parsedMembers.data.items);
      }

      if (can(actor, 'invite:manage')) {
        const invitesRes = await fetch('/api/v1/invites', { cache: 'no-store' });
        if (invitesRes.ok) {
          const parsedInvites = invitesListResponseSchema.parse(
            await invitesRes.json(),
          );
          setInvites(parsedInvites.data);
        }
      } else {
        setInvites([]);
      }
    } catch {
      setNotice({ type: 'error', text: 'Unable to load team workspace data.' });
    } finally {
      setLoading(false);
    }
  }, [actor]);

  useEffect(() => {
    void loadData();
  }, [loadData, me?.profile.id, me?.profile.role]);

  useEffect(() => {
    if (!isAdmin && tab === 'onboarding') {
      setTab('members');
    }
  }, [isAdmin, tab]);

  const activeCount = members.filter((m) => m.profile.status === 'active').length;
  const pendingMembers = members.filter(
    (m) => m.profile.status === 'pending_approval',
  );
  const activePositions = teams.reduce(
    (sum, t) => sum + t.positions.filter((p) => p.isActive).length,
    0,
  );
  const activeInvites = invites.filter((i) => i.status === 'active').length;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
            Slice 1 · Teams &amp; Onboarding
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Team Directory &amp; Positions
          </h1>
          <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
            Manage volunteers across Music, Production, and Ushering teams.
          </p>
        </div>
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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4">
          <p className="text-xs text-[var(--tacc-text-muted)]">Active Volunteers</p>
          <p className="mt-1 text-2xl font-bold">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4">
          <p className="text-xs text-[var(--tacc-text-muted)]">Active Positions</p>
          <p className="mt-1 text-2xl font-bold">{activePositions}</p>
        </div>
        {isAdmin && (
          <>
            <div className="rounded-xl border border-[#FBB03B]/30 bg-[var(--tacc-surface)] p-4">
              <p className="text-xs text-[var(--tacc-text-muted)]">Pending Queue</p>
              <p className="mt-1 text-2xl font-bold text-[#FBB03B]">
                {pendingMembers.length}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4">
              <p className="text-xs text-[var(--tacc-text-muted)]">Open Invites</p>
              <p className="mt-1 text-2xl font-bold">{activeInvites}</p>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--tacc-border)] pb-3">
        {(
          [
            { key: 'members', label: 'Members' },
            { key: 'positions', label: 'Positions' },
            ...(isAdmin
              ? [
                  {
                    key: 'onboarding' as const,
                    label: `Onboarding (${pendingMembers.length})`,
                  },
                ]
              : []),
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === item.key
                ? 'bg-[#F15A24] text-[#121214]'
                : 'border border-[var(--tacc-border)] bg-[var(--tacc-surface)] text-[var(--tacc-text-muted)] hover:text-[var(--tacc-text)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-sm text-[var(--tacc-text-muted)]">
          Loading directory...
        </div>
      ) : tab === 'members' ? (
        <MembersTab
          teams={teams}
          members={members}
          onRefresh={loadData}
          onNotice={(type, text) => setNotice({ type, text })}
        />
      ) : tab === 'positions' ? (
        <PositionsTab
          teams={teams}
          onRefresh={loadData}
          onNotice={(type, text) => setNotice({ type, text })}
        />
      ) : (
        <OnboardingTab
          teams={teams}
          pendingMembers={pendingMembers}
          invites={invites}
          onRefresh={loadData}
          onNotice={(type, text) => setNotice({ type, text })}
        />
      )}
    </div>
  );
}
