'use client';

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  can,
  deleteResourceResponseSchema,
  servicesListResponseSchema,
  serviceSummaryResponseSchema,
  type ServiceSummary,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { apiFetch } from '@/lib/api/client';
import { loadOfflineSnapshot } from '@/lib/offline/db';
import { useDialogBehavior } from '@/lib/ui/useDialogBehavior';
import { ShareLineupButton } from './ShareLineupModal';

export function ServicesWorkspace() {
  const { actor, me } = useApp();
  const canCreate = actor ? can(actor, 'service:create') : false;
  const canDelete = actor ? can(actor, 'service:delete') : false;

  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error' | 'offline';
    text: string;
  } | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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

  const createDialogRef = useRef<HTMLFormElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement | null>(null);

  const closeCreateModal = useCallback(() => {
    setShowCreate(false);
    setCreateError(null);
  }, []);

  useDialogBehavior({
    open: showCreate,
    containerRef: createDialogRef,
    initialFocusRef: titleInputRef,
    onEscape: closeCreateModal,
  });

  useEffect(() => {
    if (confirmDeleteId) {
      requestAnimationFrame(() => cancelDeleteRef.current?.focus());
    }
  }, [confirmDeleteId]);

  const loadServices = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!actor || actor.status !== 'active') return;
      if (!options?.silent) {
        setLoadState('loading');
      }
      setLoadError(null);

      const res = await apiFetch('/api/v1/services', servicesListResponseSchema);
      if (res.ok) {
        setServices(res.data);
        setLoadState('ready');
        return;
      }

      if (res.networkError) {
        const cached = await loadOfflineSnapshot();
        if (cached) {
          setServices(cached.services.map((d) => d.service));
          setLoadState('ready');
          setNotice({
            type: 'offline',
            text: 'Offline mode — showing cached services.',
          });
          return;
        }
      }

      if (!options?.silent) {
        setLoadError(res.message);
        setLoadState('error');
      } else {
        setNotice({ type: 'error', text: res.message });
      }
    },
    [actor],
  );

  useEffect(() => {
    void loadServices();
  }, [loadServices, me?.profile.id, me?.profile.role]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setCreateError(null);

    if (title.trim().length < 2) {
      setCreateError('Service title must be at least 2 characters.');
      titleInputRef.current?.focus();
      return;
    }

    if (endTime && endTime <= startTime) {
      setCreateError('End time must be later than start time.');
      return;
    }

    let rehearsalIso: string | null = null;
    if (rehearsalAt) {
      const parsedDate = new Date(rehearsalAt);
      if (Number.isNaN(parsedDate.getTime())) {
        setCreateError('Rehearsal date and time is invalid.');
        return;
      }
      rehearsalIso = parsedDate.toISOString();
    }

    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        '/api/v1/services',
        serviceSummaryResponseSchema,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            serviceType: serviceType.trim() || 'Sunday Service',
            serviceDate,
            startTime,
            endTime: endTime || null,
            location: location.trim() || 'Main Sanctuary',
            rehearsalAt: rehearsalIso,
            themeNotes: themeNotes.trim() || null,
            status,
          }),
        },
      );

      if (!res.ok) {
        const firstDetail = res.details?.[0]?.message;
        setCreateError(
          firstDetail ? `${res.message} ${firstDetail}` : res.message,
        );
        return;
      }

      setTitle('');
      setThemeNotes('');
      setRehearsalAt('');
      closeCreateModal();
      setNotice({
        type: 'success',
        text: `Created "${res.data.title}".`,
      });
      await loadServices({ silent: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(service: ServiceSummary) {
    setDeletingId(service.id);
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch(
        `/api/v1/services/${service.id}`,
        deleteResourceResponseSchema,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        setNotice({ type: 'error', text: res.message });
        return;
      }
      setConfirmDeleteId(null);
      setNotice({ type: 'success', text: `Deleted "${service.title}".` });
      await loadServices({ silent: true });
    } finally {
      setDeletingId(null);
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
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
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
            onClick={() => {
              setCreateError(null);
              setShowCreate(true);
            }}
            className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] transition-colors hover:bg-[#FBB03B] md:min-h-10"
          >
            + New Service
          </button>
        )}
      </header>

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

      {loadState === 'loading' ? (
        <div
          aria-label="Loading services"
          className="grid gap-3 md:grid-cols-2"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
            >
              <div className="h-5 w-44 animate-pulse rounded bg-[var(--tacc-surface-muted)]" />
              <div className="h-4 w-56 animate-pulse rounded bg-[var(--tacc-surface-muted)]" />
              <div className="h-8 w-full animate-pulse rounded-lg bg-[var(--tacc-surface-muted)]" />
            </div>
          ))}
        </div>
      ) : loadState === 'error' ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-3 rounded-xl border border-red-600/40 bg-red-500/10 p-6 text-sm text-[var(--tacc-danger-text)]"
        >
          <p className="font-semibold">{loadError ?? 'Failed to load services.'}</p>
          <button
            type="button"
            onClick={() => void loadServices()}
            className="inline-flex min-h-11 items-center rounded-lg border border-current px-4 py-2 text-sm font-semibold hover:bg-red-500/10 md:min-h-9"
          >
            Retry
          </button>
        </div>
      ) : services.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center text-sm text-[var(--tacc-text-muted)]">
          <p>No upcoming services scheduled.</p>
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setShowCreate(true);
              }}
              className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-xs font-semibold text-[#121214] hover:bg-[#FBB03B] md:min-h-9"
            >
              + Schedule First Service
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {Array.from(grouped.entries()).map(([date, list]) => (
            <section key={date} className="flex flex-col gap-3">
              <h2 className="text-sm font-bold tracking-wider text-[var(--tacc-amber-text)] uppercase tabular-nums">
                {date}
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {list.map((svc) => {
                  const isConfirming = confirmDeleteId === svc.id;
                  const isDeleting = deletingId === svc.id;

                  return (
                    <article
                      key={svc.id}
                      className="flex min-w-0 flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-bold leading-snug">
                            {svc.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--tacc-text-muted)] tabular-nums">
                            {svc.startTime}
                            {svc.endTime ? ` – ${svc.endTime}` : ''} ·{' '}
                            {svc.location}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold uppercase ${
                            svc.status === 'published'
                              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                              : 'bg-[#FBB03B]/20 text-[var(--tacc-amber-text)]'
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

                      <div className="flex flex-wrap gap-2 text-xs tabular-nums">
                        <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-800 dark:text-emerald-300">
                          {svc.assignmentCounts.confirmed} confirmed
                        </span>
                        <span className="rounded bg-[#FBB03B]/20 px-2 py-0.5 font-medium text-[var(--tacc-amber-text)]">
                          {svc.assignmentCounts.pending} pending
                        </span>
                        {svc.assignmentCounts.declined > 0 && (
                          <span className="rounded bg-red-500/15 px-2 py-0.5 font-medium text-[var(--tacc-danger-text)]">
                            {svc.assignmentCounts.declined} declined
                          </span>
                        )}
                      </div>

                      <div className="mt-auto border-t border-[var(--tacc-border)] pt-3">
                        {isConfirming ? (
                          <div
                            role="alert"
                            className="flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="text-xs font-medium text-[var(--tacc-danger-text)]">
                              Delete &ldquo;{svc.title}&rdquo;?
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                ref={cancelDeleteRef}
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-3 text-xs font-medium hover:bg-[var(--tacc-surface-muted)] disabled:opacity-50 md:min-h-8"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleDelete(svc)}
                                className="inline-flex min-h-11 items-center rounded-lg bg-[#B91C1C] px-3 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50 md:min-h-8"
                              >
                                {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                href={`/services/${svc.id}`}
                                className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-3 py-1.5 text-xs font-semibold text-[#121214] transition-colors hover:bg-[#FBB03B] md:min-h-9"
                              >
                                Open Roster Matrix
                              </Link>
                              <ShareLineupButton serviceId={svc.id} />
                            </div>
                            {canDelete && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteId(svc.id)}
                                className="inline-flex min-h-11 items-center rounded-lg border border-red-600/40 px-3 py-1 text-xs font-semibold text-[var(--tacc-danger-text)] hover:bg-red-500/10 disabled:opacity-50 md:min-h-9"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {showCreate && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-service-title"
          onClick={closeCreateModal}
        >
          <form
            ref={createDialogRef}
            noValidate
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreate(e)}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6"
          >
            <h3 id="create-service-title" className="text-lg font-bold">
              Schedule New Service
            </h3>

            {createError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-600/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-[var(--tacc-danger-text)]"
              >
                {createError}
              </div>
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-medium sm:col-span-2">
                Service Title
                <input
                  ref={titleInputRef}
                  required
                  maxLength={120}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  placeholder="Sunday 1st Service"
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Type
                <input
                  maxLength={64}
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value)}
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Status
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as 'draft' | 'published')
                  }
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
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
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Location
                <input
                  maxLength={120}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Start Time
                <input
                  required
                  type="time"
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base tabular-nums md:h-9 md:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium">
                End Time
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base tabular-nums md:h-9 md:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium sm:col-span-2">
                Rehearsal Date &amp; Time (Optional)
                <input
                  type="datetime-local"
                  value={rehearsalAt}
                  onChange={(e) => setRehearsalAt(e.target.value)}
                  className="h-11 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 text-base md:h-9 md:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium sm:col-span-2">
                Theme / Notes (Optional)
                <textarea
                  rows={2}
                  maxLength={400}
                  value={themeNotes}
                  onChange={(e) => setThemeNotes(e.target.value)}
                  className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-base md:text-sm"
                />
              </label>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeCreateModal}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm hover:bg-[var(--tacc-surface-muted)] md:min-h-10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50 md:min-h-10"
              >
                {busy ? 'Creating...' : 'Create Service'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
