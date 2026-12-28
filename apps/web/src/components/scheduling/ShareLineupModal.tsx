'use client';

import { useCallback, useEffect, useState } from 'react';
import { shareTextResponseSchema, type ChatFormat } from '@paw/shared';

interface ShareLineupButtonProps {
  serviceId: string;
  label?: string;
}

const FORMATS: Array<{ key: ChatFormat; label: string }> = [
  { key: 'messenger', label: 'Messenger' },
  { key: 'viber', label: 'Viber' },
  { key: 'whatsapp', label: 'WhatsApp' },
];

export function ShareLineupButton({
  serviceId,
  label = 'Copy Lineup',
}: ShareLineupButtonProps) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<ChatFormat>('messenger');
  const [includeRehearsal, setIncludeRehearsal] = useState(true);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadShareText = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/v1/services/${serviceId}/share-text?format=${format}&includeRehearsal=${includeRehearsal}`,
        { cache: 'no-store' },
      );
      if (!res.ok) return;
      const parsed = shareTextResponseSchema.parse(await res.json());
      setText(parsed.data.text);
    } finally {
      setLoading(false);
    }
  }, [serviceId, format, includeRehearsal]);

  useEffect(() => {
    if (open) {
      void loadShareText();
    }
  }, [open, loadShareText]);

  async function copyToClipboard() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg border border-[#FBB03B]/40 bg-[#FBB03B]/10 px-3 py-1.5 text-xs font-semibold text-[#FBB03B] transition hover:bg-[#FBB03B]/20"
      >
        {label}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold">Copy Lineup for Group Chat</h3>
                <p className="mt-0.5 text-xs text-[var(--tacc-text-muted)]">
                  Formatted cleanly for pasting into Messenger, Viber, or
                  WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs text-[var(--tacc-text-muted)] hover:text-[var(--tacc-text)]"
              >
                Close
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {FORMATS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFormat(item.key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      format === item.key
                        ? 'bg-[#F15A24] text-[#121214]'
                        : 'border border-[var(--tacc-border)] text-[var(--tacc-text-muted)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={includeRehearsal}
                  onChange={(e) => setIncludeRehearsal(e.target.checked)}
                />
                Include Rehearsal
              </label>
            </div>

            <textarea
              readOnly
              rows={12}
              value={loading ? 'Generating formatted lineup...' : text}
              className="mt-4 w-full rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] p-3 font-mono text-xs leading-relaxed"
            />

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-xs font-medium"
              >
                Close
              </button>
              <button
                type="button"
                disabled={loading || !text}
                onClick={() => void copyToClipboard()}
                className="rounded-lg bg-[#F15A24] px-4 py-2 text-xs font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
              >
                {copied ? 'Copied!' : 'Copy to Clipboard'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
