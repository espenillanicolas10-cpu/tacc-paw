'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  can,
  servicesListResponseSchema,
  type RbacAction,
  type RbacResource,
  type ServiceSummary,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { ShareLineupButton } from '@/components/scheduling/ShareLineupModal';

const TEAMS = [
  {
    name: 'Music Team',
    accent: 'border-t-[#E52521]',
    categories: [
      { label: 'Musician', items: 'Keys · Drums · Acoustic · Electric · Bass' },
      { label: 'Singer', items: 'Worship Leader · Backup Vocalist' },
      { label: 'Dancer', items: 'Choreo Lead · Dancer' },
    ],
  },
  {
    name: 'Production Team',
    accent: 'border-t-[#F15A24]',
    categories: [
      { label: 'Tech', items: 'FOH Sound · Lights · Camera & Livestream' },
      { label: 'Presentors', items: 'Slides & Lyrics Operator' },
    ],
  },
  {
    name: 'Ushering Team',
    accent: 'border-t-[#FBB03B]',
    categories: [
      {
        label: 'Ushering',
        items:
          'Head Usher · Entrance & Greeter · Sanctuary & Seating · Offering & Communion',
      },
    ],
  },
] as const;

const CAPABILITY_CHECKS: Array<{
  label: string;
  action: RbacAction;
  resource?: RbacResource;
}> = [
  { label: 'View published services', action: 'service:read' },
  {
    label: 'Assign Music roster',
    action: 'assignment:manage',
    resource: { teamSlug: 'music' },
  },
  {
    label: 'Assign Production roster',
    action: 'assignment:manage',
    resource: { teamSlug: 'production' },
  },
  {
    label: 'Assign Ushering roster',
    action: 'assignment:manage',
    resource: { teamSlug: 'ushering' },
  },
  { label: 'Edit Music songs & cues', action: 'song:manage' },
  { label: 'Edit Tech & Presentor cues', action: 'run_of_show:cue_tech' },
  { label: 'Edit Usher cues', action: 'run_of_show:cue_usher' },
  { label: 'Approve pending members', action: 'member:approve' },
  { label: 'Manage custom positions', action: 'position:manage' },
  { label: 'Delete services', action: 'service:delete' },
];

export default function DashboardPage() {
  const { me, actor } = useApp();
  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadServices = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    try {
      const res = await fetch('/api/v1/services', { cache: 'no-store' });
      if (!res.ok) return;
      setServices(servicesListResponseSchema.parse(await res.json()).data);
    } catch {
      // Non-blocking dashboard widget
    }
  }, [actor]);

  useEffect(() => {
    void loadServices();
  }, [loadServices, me?.profile.id, me?.profile.role]);

  async function quickConfirm(assignmentId: string) {
    setBusyId(assignmentId);
    try {
      const res = await fetch(`/api/v1/assignments/${assignmentId}/respond`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'confirmed' }),
      });
      if (res.ok) {
        await loadServices();
      }
    } finally {
      setBusyId(null);
    }
  }

  const mySlots = services.flatMap((svc) =>
    svc.myAssignments.map((asn) => ({ service: svc, assignment: asn })),
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-1 text-xs font-semibold text-[#FBB03B]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ background: 'var(--tacc-gradient-flame)' }}
              />
              Slice 2 Ready · Scheduling Live
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              {me ? `Welcome, ${me.profile.fullName}` : 'TACC Worship & Services'}
            </h1>
            <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
              Confirm upcoming assignments, check team schedules, or switch demo
              personas to test scoped RBAC permissions.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-lg border border-[#F15A24]/40 bg-[#F15A24]/15 px-3 py-1.5 text-xs font-semibold text-[#F15A24] uppercase">
              {me?.profile.role.replace('_', ' ') ?? 'guest'}
            </span>
            {me?.ledTeamSlugs.map((slug) => (
              <span
                key={slug}
                className="rounded-lg border border-[#FBB03B]/40 bg-[#FBB03B]/15 px-3 py-1.5 text-xs font-semibold text-[#FBB03B] uppercase"
              >
                Leads: {slug}
              </span>
            ))}
          </div>
        </div>

        {me && me.positions.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {me.positions.map((pos) => (
              <span
                key={pos.positionId}
                className="rounded-md border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2.5 py-1 text-xs font-medium"
              >
                {pos.category}: {pos.positionName}
                {pos.isPrimary ? ' ★' : ''}
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">My Upcoming Services</h2>
          <Link
            href="/services"
            className="text-xs font-semibold text-[#F15A24] hover:underline"
          >
            View All Services →
          </Link>
        </div>
        {mySlots.length === 0 ? (
          <p className="text-sm text-[var(--tacc-text-muted)]">
            You have no upcoming roster assignments yet.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {mySlots.map(({ service, assignment }) => (
              <div
                key={assignment.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 p-3.5 text-sm"
              >
                <div>
                  <p className="font-semibold">
                    {service.title}{' '}
                    <span className="text-xs font-normal text-[#FBB03B]">
                      ({service.serviceDate} · {service.startTime})
                    </span>
                  </p>
                  <p className="text-xs text-[var(--tacc-text-muted)]">
                    {assignment.teamName} — {assignment.category}:{' '}
                    {assignment.positionName}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      assignment.status === 'confirmed'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : assignment.status === 'declined'
                          ? 'bg-[#E52521]/15 text-[#E52521]'
                          : 'bg-[#FBB03B]/15 text-[#FBB03B]'
                    }`}
                  >
                    {assignment.status}
                  </span>
                  {assignment.status === 'pending' && (
                    <button
                      type="button"
                      disabled={busyId === assignment.id}
                      onClick={() => void quickConfirm(assignment.id)}
                      className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-[#121214] hover:bg-emerald-400"
                    >
                      Confirm
                    </button>
                  )}
                  <ShareLineupButton serviceId={service.id} label="Copy" />
                  <Link
                    href={`/services/${service.id}`}
                    className="rounded-lg border border-[var(--tacc-border)] px-3 py-1 text-xs font-medium hover:border-[#F15A24]"
                  >
                    Open
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Live RBAC Capabilities</h2>
          <span className="text-xs text-[var(--tacc-text-muted)]">
            Powered by <code>@paw/shared</code> <code>can()</code>
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {CAPABILITY_CHECKS.map((check) => {
            const allowed = actor
              ? can(actor, check.action, check.resource)
              : false;
            return (
              <div
                key={check.label}
                className="flex items-center justify-between rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-3 py-2 text-sm"
              >
                <span>{check.label}</span>
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                    allowed
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-[#E52521]/15 text-[#E52521]'
                  }`}
                >
                  {allowed ? 'Allow' : 'Deny'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {TEAMS.map((team) => (
          <div
            key={team.name}
            className={`rounded-2xl border border-[var(--tacc-border)] border-t-4 ${team.accent} bg-[var(--tacc-surface)] p-5`}
          >
            <h2 className="text-base font-bold">{team.name}</h2>
            <div className="mt-3 flex flex-col gap-3">
              {team.categories.map((cat) => (
                <div key={cat.label}>
                  <p className="text-xs font-semibold tracking-wider text-[var(--tacc-text-muted)] uppercase">
                    {cat.label}
                  </p>
                  <p className="mt-0.5 text-sm">{cat.items}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      <footer className="flex flex-wrap gap-3 text-xs font-medium">
        <Link
          href="/services"
          className="rounded-lg bg-[#F15A24] px-3 py-2 font-semibold text-[#121214] hover:bg-[#FBB03B]"
        >
          Open /services
        </Link>
        <Link
          href="/availability"
          className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 py-2 hover:border-[#F15A24]"
        >
          /availability
        </Link>
        <Link
          href="/team"
          className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 py-2 hover:border-[#F15A24]"
        >
          /team Directory
        </Link>
        <Link
          href="/invite/paw_demo_welcome_2026"
          className="rounded-lg border border-[#FBB03B]/40 bg-[#FBB03B]/10 px-3 py-2 text-[#FBB03B] hover:border-[#FBB03B]"
        >
          Sample Invite
        </Link>
      </footer>
    </div>
  );
}
