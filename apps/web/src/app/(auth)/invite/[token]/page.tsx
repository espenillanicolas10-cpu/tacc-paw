'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  acceptInviteResponseSchema,
  invitePreviewResponseSchema,
  type InvitePreview,
} from '@paw/shared';
import { DemoRoleSwitcher } from '@/components/layout/DemoRoleSwitcher';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { useApp } from '@/components/providers/AppProvider';
import { isDemoModeClientEnabled } from '@/lib/supabase/config';

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const { me, refreshMe } = useApp();
  const demoMode = isDemoModeClientEnabled();

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/v1/auth/accept-invite?token=${encodeURIComponent(token)}`,
          { cache: 'no-store' },
        );
        const body: unknown = await res.json();
        if (!res.ok) {
          setPreview(null);
          setMessage({ type: 'error', text: 'Invite link not found.' });
          return;
        }
        const parsed = invitePreviewResponseSchema.parse(body);
        setPreview(parsed.data);
      } catch {
        setMessage({ type: 'error', text: 'Failed to load invite details.' });
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [token]);

  async function acceptInvite() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/v1/auth/accept-invite', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const body = (await res.json()) as {
        ok: boolean;
        error?: { message: string };
      };
      if (!res.ok || !body.ok) {
        setMessage({
          type: 'error',
          text: body.error?.message ?? 'Could not accept invite.',
        });
        return;
      }
      const parsed = acceptInviteResponseSchema.parse(body);
      setMessage({
        type: 'success',
        text: `Welcome ${parsed.data.profile.fullName}! Your account is now active.`,
      });
      setPreview((prev) => (prev ? { ...prev, status: 'used' } : prev));
      await refreshMe();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--tacc-bg)] p-6">
      <div className="w-full max-w-md rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#121214] p-2 ring-1 ring-[var(--tacc-border)]">
              <Image
                src="/tacc-logo.png"
                alt="TACC Flame Torch logo"
                width={32}
                height={32}
                priority
              />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight">
                Ministry Invite
              </h1>
              <p className="text-xs text-[var(--tacc-text-muted)]">
                TACC Worship &amp; Services
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>

        {loading ? (
          <p className="text-sm text-[var(--tacc-text-muted)]">
            Checking invite token...
          </p>
        ) : preview ? (
          <div className="flex flex-col gap-3 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/60 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--tacc-text-muted)]">
                Status
              </span>
              <span
                className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${
                  preview.status === 'active'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-[#FBB03B]/15 text-[#FBB03B]'
                }`}
              >
                {preview.status}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--tacc-text-muted)]">
                Assigned Role
              </span>
              <span className="font-semibold capitalize">
                {preview.assignedRole.replace('_', ' ')}
              </span>
            </div>
            {preview.notes && (
              <p className="text-xs text-[var(--tacc-text-muted)]">
                {preview.notes}
              </p>
            )}
          </div>
        ) : null}

        {demoMode ? (
          <div className="mt-4 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/40 p-3">
            <DemoRoleSwitcher />
            {me && (
              <p className="mt-2 text-xs text-[var(--tacc-text-muted)]">
                Redeeming as <strong>{me.profile.fullName}</strong> (
                {me.profile.status})
              </p>
            )}
          </div>
        ) : me ? (
          <div className="mt-4 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/40 p-3">
            <p className="text-xs text-[var(--tacc-text-muted)]">
              Redeeming as{' '}
              <strong className="text-[var(--tacc-text)]">
                {me.profile.fullName}
              </strong>{' '}
              ({me.profile.status})
            </p>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-2 rounded-xl border border-[#FBB03B]/30 bg-[#FBB03B]/10 p-3 text-xs text-[var(--tacc-text)]">
            <p className="font-semibold text-[var(--tacc-amber-text)]">
              Sign in to accept this invite
            </p>
            <p className="text-[var(--tacc-text-muted)]">
              Sign in with an existing account or create a new volunteer account
              first, then return to this invite link.
            </p>
            <div className="mt-1 flex flex-wrap gap-2">
              <Link
                href="/login"
                className="inline-flex min-h-9 items-center rounded-lg bg-[#F15A24] px-3 py-1.5 text-xs font-semibold text-[#121214] hover:bg-[#FBB03B]"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="inline-flex min-h-9 items-center rounded-lg border border-[var(--tacc-border)] px-3 py-1.5 text-xs font-medium hover:border-[#F15A24]"
              >
                Create Account
              </Link>
            </div>
          </div>
        )}

        {message && (
          <div
            className={`mt-4 rounded-lg border px-3 py-2 text-xs ${
              message.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                : 'border-[#E52521]/40 bg-[#E52521]/10 text-[#E52521]'
            }`}
          >
            {message.text}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3">
          {preview?.status === 'active' && (demoMode || me) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void acceptInvite()}
              className="w-full rounded-lg bg-[#F15A24] px-4 py-2.5 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
            >
              Accept Invite &amp; Activate Account
            </button>
          )}
          <Link
            href="/"
            className="w-full rounded-lg border border-[var(--tacc-border)] px-4 py-2.5 text-center text-sm font-medium hover:border-[#F15A24]"
          >
            Go to Workspace
          </Link>
        </div>
      </div>
    </main>
  );
}
