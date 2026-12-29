'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { shareTextResponseSchema, type ChatFormat } from '@paw/shared';
import { apiFetch } from '@/lib/api/client';
import { useDialogBehavior } from '@/lib/ui/useDialogBehavior';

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
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useDialogBehavior({
    open,
    containerRef: dialogRef,
    initialFocusRef: closeBtnRef,
    onEscape: () => setOpen(false),
  });

  const loadShareText = useCallback(async () => {
    setLoading(true);
    setError(null);
    setCopyError(null);
    try {
      const res = await apiFetch(
        `/api/v1/services/${serviceId}/share-text?format=${format}&includeRehearsal=${includeRehearsal}`,
        shareTextResponseSchema,
      );
      if (!res.ok) {
        setText('');
        setError(res.message);
        return;
      }
      setText(res.data.text);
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
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
      setCopyError(
        'Clipboard access was blocked. Select the text below and copy manually.',
      );
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center rounded-lg border border-[#FBB03B]/50 bg-[#FBB03B]/15 px-3 py-1.5 text-xs font-semibold text-[var(--tacc-amber-text)] transition hover:bg-[#FBB03B]/25 md:min-h-9"
      >
        {label}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-lineup-title"
          onClick={() => setOpen(false)}
        >
          <div
            ref={dialogRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="share-lineup-title" className="text-lg font-bold">
                  Copy Lineup for Group Chat
                </h3>
                <p className="mt-0.5 text-xs text-[var(--tacc-text-muted)]">
                  Formatted cleanly for pasting into Messenger, Viber, or
                  WhatsApp.
                </p>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-11 items-center rounded px-2 text-xs text-[var(--tacc-text-muted)] hover:text-[var(--tacc-text)] md:min-h-8"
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
                    className={`inline-flex min-h-11 items-center rounded-lg px-3 py-1.5 text-xs font-semibold md:min-h-9 ${
                      format === item.key
                        ? 'bg-[#F15A24] text-[#121214]'
                        : 'border border-[var(--tacc-border)] text-[var(--tacc-text-muted)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs md:min-h-9">
                <input
                  type="checkbox"
                  checked={includeRehearsal}
                  onChange={(e) => setIncludeRehearsal(e.target.checked)}
                />
                Include Rehearsal
              </label>
            </div>

            {error ? (
              <div
                role="alert"
                className="mt-4 flex flex-col items-start gap-3 rounded-xl border border-red-600/40 bg-red-500/10 p-4 text-xs text-[var(--tacc-danger-text)]"
              >
                <p className="font-medium">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadShareText()}
                  className="inline-flex min-h-11 items-center rounded-lg border border-current px-3 py-1.5 font-semibold md:min-h-8"
                >
                  Retry
                </button>
              </div>
            ) : (
              <textarea
                readOnly
                rows={12}
                value={loading ? 'Generating formatted lineup...' : text}
                className="mt-4 w-full rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] p-3 font-mono text-xs leading-relaxed"
              />
            )}

            {copyError && (
              <p
                role="alert"
                className="mt-2 text-xs font-medium text-[var(--tacc-amber-text)]"
              >
                {copyError}
              </p>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-xs font-medium md:min-h-9"
              >
                Close
              </button>
              <button
                type="button"
                disabled={loading || !text || Boolean(error)}
                onClick={() => void copyToClipboard()}
                className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-xs font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50 md:min-h-9"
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
