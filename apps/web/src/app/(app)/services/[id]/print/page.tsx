'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  formatDurationLabel,
  runOfShowResponseSchema,
  serviceDetailResponseSchema,
  type RunOfShowData,
  type ServiceDetail,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { apiFetch } from '@/lib/api/client';
import { loadOfflineSnapshot } from '@/lib/offline/db';

export default function PrintServicePage() {
  const { id } = useParams<{ id: string }>();
  const { actor, loading: authLoading } = useApp();
  const [detail, setDetail] = useState<ServiceDetail | null>(null);
  const [ros, setRos] = useState<RunOfShowData | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState(false);

  const load = useCallback(async () => {
    if (authLoading) return;
    if (!actor || actor.status !== 'active') return;
    setLoadState('loading');
    setLoadError(null);
    setOfflineNotice(false);

    const [svcRes, rosRes] = await Promise.all([
      apiFetch(`/api/v1/services/${id}`, serviceDetailResponseSchema),
      apiFetch(`/api/v1/services/${id}/run-of-show`, runOfShowResponseSchema),
    ]);

    if (!svcRes.ok) {
      if (svcRes.networkError) {
        const cached = await loadOfflineSnapshot();
        const cachedSvc = cached?.services.find((s) => s.service.id === id);
        if (cachedSvc) {
          setDetail(cachedSvc);
          setRos(
            cached?.runOfShows.find((r) => r.serviceId === id) ?? null,
          );
          setOfflineNotice(true);
          setLoadState('ready');
          return;
        }
      }
      setDetail(null);
      setRos(null);
      setLoadError(svcRes.message);
      setLoadState('error');
      return;
    }

    setDetail(svcRes.data);
    setRos(rosRes.ok ? rosRes.data : null);
    setLoadState('ready');
  }, [actor, authLoading, id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loadState === 'loading') {
    return (
      <div className="mx-auto max-w-4xl rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-sm text-[var(--tacc-text-muted)]">
        Preparing printable service sheet...
      </div>
    );
  }

  if (loadState === 'error' || !detail) {
    return (
      <div
        role="alert"
        className="mx-auto flex max-w-xl flex-col items-start gap-3 rounded-xl border border-red-600/40 bg-red-500/10 p-6 text-sm text-[var(--tacc-danger-text)]"
      >
        <h1 className="text-lg font-bold">Could Not Prepare Print Sheet</h1>
        <p>{loadError ?? 'Service could not be loaded.'}</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void load()}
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

  return (
    <div className="mx-auto max-w-4xl bg-white p-6 text-[#121214] print:p-0">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
        <Link
          href={`/services/${id}`}
          className="text-xs font-medium text-zinc-700 hover:underline"
        >
          ← Back to Service
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg bg-[#F15A24] px-4 py-1.5 text-xs font-semibold text-white"
        >
          Print / Save PDF
        </button>
      </div>

      {offlineNotice && (
        <div
          role="status"
          className="no-print mb-4 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900"
        >
          Offline mode — printing from your cached service snapshot.
        </div>
      )}

      <header className="flex items-center justify-between border-b-2 border-[#121214] pb-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-[#121214] p-2">
            <Image
              src="/tacc-logo.png"
              alt="TACC Flame Torch"
              width={36}
              height={36}
            />
          </div>
          <div>
            <p className="text-xs font-bold tracking-widest text-[#9E2F0A] uppercase">
              TACC Worship &amp; Services (PAW)
            </p>
            <h1 className="text-2xl font-bold">{detail.service.title}</h1>
            <p className="text-xs text-zinc-600 tabular-nums">
              {detail.service.serviceDate} · {detail.service.startTime}
              {detail.service.endTime ? ` – ${detail.service.endTime}` : ''} ·{' '}
              {detail.service.location}
            </p>
          </div>
        </div>
        {ros && (
          <div className="text-right text-xs text-zinc-600 tabular-nums">
            <p>
              Est. End: <strong>{ros.estimatedEndTime}</strong>
            </p>
            <p>
              Duration:{' '}
              <strong>{formatDurationLabel(ros.totalDurationSeconds)}</strong>
            </p>
          </div>
        )}
      </header>

      <section className="mt-5">
        <h2 className="mb-2 text-sm font-bold tracking-wider uppercase">
          Team Roster
        </h2>
        <div className="grid grid-cols-3 gap-3 text-xs">
          {(['music', 'production', 'ushering'] as const).map((slug) => {
            const rows = detail.assignments.filter(
              (a) => a.teamSlug === slug && a.status !== 'declined',
            );
            return (
              <div key={slug} className="rounded border border-zinc-300 p-2.5">
                <p className="mb-1 font-bold capitalize">{slug} Team</p>
                {rows.length === 0 ? (
                  <p className="text-zinc-500">Unassigned</p>
                ) : (
                  <ul className="space-y-1">
                    {rows.map((row) => (
                      <li key={row.id}>
                        <span className="font-medium">{row.positionName}:</span>{' '}
                        {row.memberName} ({row.status})
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-bold tracking-wider uppercase">
          Run-of-Show Timeline
        </h2>
        <table className="w-full border-collapse border border-zinc-300 text-left text-xs">
          <thead className="bg-zinc-100">
            <tr>
              <th className="border border-zinc-300 px-2 py-1.5">Time</th>
              <th className="border border-zinc-300 px-2 py-1.5">Item</th>
              <th className="border border-zinc-300 px-2 py-1.5">Music</th>
              <th className="border border-zinc-300 px-2 py-1.5">Tech</th>
              <th className="border border-zinc-300 px-2 py-1.5">Presentor</th>
              <th className="border border-zinc-300 px-2 py-1.5">Usher</th>
            </tr>
          </thead>
          <tbody>
            {(ros?.items ?? []).map((item) => (
              <tr key={item.id}>
                <td className="border border-zinc-300 px-2 py-1.5 font-mono tabular-nums">
                  <div className="font-bold">{item.startTimestamp}</div>
                  <div className="text-xs text-zinc-500">
                    {formatDurationLabel(item.durationSeconds)}
                  </div>
                </td>
                <td className="border border-zinc-300 px-2 py-1.5">
                  <div className="font-semibold">{item.title}</div>
                  {item.effectiveKey && (
                    <div className="text-xs font-bold text-[#9E2F0A]">
                      Key: {item.effectiveKey}
                    </div>
                  )}
                </td>
                <td className="border border-zinc-300 px-2 py-1.5">
                  {item.cueMusic ?? '—'}
                </td>
                <td className="border border-zinc-300 px-2 py-1.5">
                  {item.cueTech ?? '—'}
                </td>
                <td className="border border-zinc-300 px-2 py-1.5">
                  {item.cuePresentor ?? '—'}
                </td>
                <td className="border border-zinc-300 px-2 py-1.5">
                  {item.cueUsher ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
