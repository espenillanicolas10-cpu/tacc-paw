'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  formatDurationLabel,
  runOfShowResponseSchema,
  serviceDetailResponseSchema,
  type RunOfShowData,
  type ServiceDetail,
} from '@paw/shared';

export default function PrintServicePage() {
  const { id } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<ServiceDetail | null>(null);
  const [ros, setRos] = useState<RunOfShowData | null>(null);

  useEffect(() => {
    async function load() {
      const [svcRes, rosRes] = await Promise.all([
        fetch(`/api/v1/services/${id}`, { cache: 'no-store' }),
        fetch(`/api/v1/services/${id}/run-of-show`, { cache: 'no-store' }),
      ]);
      if (svcRes.ok) {
        setDetail(serviceDetailResponseSchema.parse(await svcRes.json()).data);
      }
      if (rosRes.ok) {
        setRos(runOfShowResponseSchema.parse(await rosRes.json()).data);
      }
    }
    void load();
  }, [id]);

  if (!detail) {
    return (
      <div className="p-8 text-sm text-[var(--tacc-text-muted)]">
        Preparing printable service sheet...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl bg-white p-6 text-[#121214] print:p-0">
      <div className="no-print mb-6 flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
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
            <p className="text-[11px] font-bold tracking-widest text-[#F15A24] uppercase">
              TACC Worship &amp; Services (PAW)
            </p>
            <h1 className="text-2xl font-bold">{detail.service.title}</h1>
            <p className="text-xs text-zinc-600">
              {detail.service.serviceDate} · {detail.service.startTime}
              {detail.service.endTime ? ` – ${detail.service.endTime}` : ''} ·{' '}
              {detail.service.location}
            </p>
          </div>
        </div>
        {ros && (
          <div className="text-right text-xs text-zinc-600">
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
                <td className="border border-zinc-300 px-2 py-1.5 font-mono">
                  <div className="font-bold">{item.startTimestamp}</div>
                  <div className="text-[10px] text-zinc-500">
                    {formatDurationLabel(item.durationSeconds)}
                  </div>
                </td>
                <td className="border border-zinc-300 px-2 py-1.5">
                  <div className="font-semibold">{item.title}</div>
                  {item.effectiveKey && (
                    <div className="text-[10px] font-bold text-[#F15A24]">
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
