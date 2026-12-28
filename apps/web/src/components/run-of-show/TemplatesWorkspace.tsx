'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  can,
  formatDurationLabel,
  templatesListResponseSchema,
  type ServiceTemplate,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';

export function TemplatesWorkspace() {
  const { actor, me } = useApp();
  const canCreate = actor ? can(actor, 'template:create_edit') : false;
  const canDelete = actor ? can(actor, 'template:delete') : false;

  const [templates, setTemplates] = useState<ServiceTemplate[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [defaultStart, setDefaultStart] = useState('09:00');
  const [firstItemTitle, setFirstItemTitle] = useState('Opening Worship');
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadTemplates = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    const res = await fetch('/api/v1/templates', { cache: 'no-store' });
    if (res.ok) {
      setTemplates(templatesListResponseSchema.parse(await res.json()).data);
    }
  }, [actor]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates, me?.profile.id, me?.profile.role]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/v1/templates', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          defaultStart: defaultStart || null,
          items: [
            {
              itemType: 'song',
              title: firstItemTitle.trim() || 'Opening Worship',
              durationSeconds: 300,
              assigneeLabel: 'Worship Leader',
            },
          ],
        }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not create template.',
        });
        return;
      }
      setName('');
      setDescription('');
      setNotice({ type: 'success', text: 'Service template created.' });
      await loadTemplates();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/templates/${id}`, { method: 'DELETE' });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setNotice({
          type: 'error',
          text: body.error?.message ?? 'Could not delete template.',
        });
        return;
      }
      setNotice({ type: 'success', text: 'Template deleted.' });
      await loadTemplates();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header>
        <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
          Slice 5 · Run-of-Show Templates
        </span>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Service Templates
        </h1>
        <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
          Reusable flows with default durations and per-team cues that can be
          applied to any service in one click.
        </p>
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

      {canCreate && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="grid gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4 sm:grid-cols-4"
        >
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Template name"
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          />
          <input
            value={firstItemTitle}
            onChange={(e) => setFirstItemTitle(e.target.value)}
            placeholder="First item title"
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <input
              type="time"
              value={defaultStart}
              onChange={(e) => setDefaultStart(e.target.value)}
              className="w-28 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] px-2 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="flex-1 rounded-lg bg-[#F15A24] px-3 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
            >
              Create
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {templates.map((tpl) => (
          <section
            key={tpl.id}
            className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-bold">{tpl.name}</h2>
                {tpl.description && (
                  <p className="mt-0.5 text-xs text-[var(--tacc-text-muted)]">
                    {tpl.description}
                  </p>
                )}
              </div>
              <span className="shrink-0 rounded bg-[#FBB03B]/15 px-2 py-0.5 text-[11px] font-semibold text-[#FBB03B]">
                {formatDurationLabel(tpl.totalDurationSeconds)}
              </span>
            </div>

            <ul className="flex flex-col gap-1.5 text-xs">
              {tpl.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 px-2.5 py-1.5"
                >
                  <span>{item.title}</span>
                  <span className="font-mono text-[10px] text-[var(--tacc-text-muted)]">
                    {formatDurationLabel(item.durationSeconds)}
                  </span>
                </li>
              ))}
            </ul>

            {canDelete && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete(tpl.id)}
                className="mt-auto self-end rounded-lg border border-[#E52521]/40 px-3 py-1 text-xs font-medium text-[#E52521] hover:bg-[#E52521]/10"
              >
                Delete
              </button>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
