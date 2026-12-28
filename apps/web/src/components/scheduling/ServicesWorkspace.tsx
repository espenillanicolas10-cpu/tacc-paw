'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  can,
  servicesListResponseSchema,
  type ServiceSummary,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { loadOfflineSnapshot } from '@/lib/offline/db';
import { ShareLineupButton } from './ShareLineupModal';

export function ServicesWorkspace() {
  const { actor, me } = useApp();
  const canCreate = actor ? can(actor, 'service:create') : false;
  const canDelete = actor ? can(actor, 'service:delete') : false;

  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [serviceType, setServiceType] = useState('Sunday Service');
  const [serviceDate, setServiceDate] = useState('2027-01-10');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [location, setLocation] = useState('Main Sanctuary');
  const [rehearsalAt, setRehearsalAt] = useState('');
  const [themeNotes, setThemeNotes] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>('published');

  const loadServices = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    setLoading(true);
    try {
      const res = await fetch('/api/v1/services', { cache: 'no-store' });
      if (!res.ok) return;
      const parsed = servicesListResponseSchema.parse(await res.json());
      setServices(parsed.data);
    } catch {
      const cached = await loadOfflineSnapshot();
      if (cached) {
        setServices(cached.services.map((d) => d.service));
        setNotice({
          type: 'success',
          text: 'Loaded services from offline cache.',
        });
      } else {
        setNotice({ type: 'error', text: 'Failed to load services.' });
      }
    } finally {
      setLoading(false);
    }
  }, [actor]);

  useEffect(() => {
    void loadServices();
  }, [loadServices, me?.profile.id, me?.profile.role]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/v1/services', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          serviceType,
          serviceDate,
          startTime,
          endTime: endTime || null,
          location: location.trim() || 'Main Sanctuary',
          rehearsalAt: rehearsalAt
            ? new Date(rehearsalAt).toISOString()
            : null,
          themeNotes: themeNotes.trim() || null,
          status,
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not create service.',
        });
        return;
      }
      setTitle('');
      setThemeNotes('');
      setShowCreate(false);
      setNotice({ type: 'success', text: 'Created service successfully.' });
      await loadServices();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(service: ServiceSummary) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/services/${service.id}`, {
        method: 'DELETE',
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not delete service.',
        });
        return;
      }
      setNotice({ type: 'success', text: `Deleted "${service.title}".` });
      await loadServices();
    } finally {
      setBusy(false);
    }
  }

  const grouped = new Map<string, ServiceSummary[]>();
  for (const svc of services) {
    const list = grouped.get(svc.serviceDate) ?? [];
    list.push(svc);
    grouped.set(svc.serviceDate, list);
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
            Slice 2 · Multi-Service Scheduling
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Services &amp; Lineups
          </h1>
          <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
            View Sunday services, Midweek gatherings, rehearsals, and roster
            confirmation status.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
          >
            + New Service
          </button>
        )}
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

      {loading ? (
        <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-sm text-[var(--tacc-text-muted)]">
          Loading services...
        </div>
      ) : services.length === 0 ? (
        <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center text-sm text-[var(--tacc-text-muted)]">
          No upcoming services scheduled.
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {Array.from(grouped.entries()).map(([date, list]) => (
            <section key={date} className="flex flex-col gap-3">
              <h2 className="text-sm font-bold tracking-wider text-[#FBB03B] uppercase">
                {date}
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {list.map((svc) => (
                  <article
                    key={svc.id}
                    className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold">{svc.title}</h3>
                        <p className="mt-0.5 text-xs text-[var(--tacc-text-muted)]">
                          {svc.startTime}
                          {svc.endTime ? ` – ${svc.endTime}` : ''} ·{' '}
                          {svc.location}
                        </p>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          svc.status === 'published'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-[#FBB03B]/15 text-[#FBB03B]'
                        }`}
                      >
                        {svc.status}
                      </span>
                    </div>

                    {svc.rehearsalAt && (
                      <p className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-2.5 py-1.5 text-xs text-[var(--tacc-text-muted)]">
                        Rehearsal:{' '}
                        <strong className="text-[var(--tacc-text)]">
                          {new Date(svc.rehearsalAt).toLocaleString()}
                        </strong>
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-400">
                        {svc.assignmentCounts.confirmed} confirmed
                      </span>
                      <span className="rounded bg-[#FBB03B]/15 px-2 py-0.5 font-medium text-[#FBB03B]">
                        {svc.assignmentCounts.pending} pending
                      </span>
                      {svc.assignmentCounts.declined > 0 && (
                        <span className="rounded bg-[#E52521]/15 px-2 py-0.5 font-medium text-[#E52521]">
                          {svc.assignmentCounts.declined} declined
                        </span>
                      )}
                    </div>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tacc-border)] pt-3">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/services/${svc.id}`}
                          className="rounded-lg bg-[#F15A24] px-3 py-1.5 text-xs font-semibold text-[#121214] hover:bg-[#FBB03B]"
                        >
                          Open Roster Matrix
                        </Link>
                        <ShareLineupButton serviceId={svc.id} />
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(svc)}
                          className="rounded-lg border border-[#E52521]/40 px-3 py-1 text-xs font-medium text-[#E52521] hover:bg-[#E52521]/10"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6"
          >
            <h3 className="text-lg font-bold">Schedule New Service</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-medium sm:col-span-2">
                Service Title
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Sunday 1st Service"
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Type
                <input
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Status
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as 'draft' | 'published')
                  }
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Service Date
                <input
                  required
                  type="date"
                  value={serviceDate}
                  onChange={(e) => setServiceDate(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Location
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Start Time
                <input
                  required
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                End Time
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium sm:col-span-2">
                Rehearsal Date &amp; Time (Optional)
                <input
                  type="datetime-local"
                  value={rehearsalAt}
                  onChange={(e) => setRehearsalAt(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium sm:col-span-2">
                Theme / Notes (Optional)
                <textarea
                  rows={2}
                  value={themeNotes}
                  onChange={(e) => setThemeNotes(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
              >
                Create Service
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
