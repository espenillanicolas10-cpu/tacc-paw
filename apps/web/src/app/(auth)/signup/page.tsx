'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { useApp } from '@/components/providers/AppProvider';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { isDemoModeClientEnabled } from '@/lib/supabase/config';

export default function SignupPage() {
  const router = useRouter();
  const { refreshMe } = useApp();
  const demoMode = isDemoModeClientEnabled();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setErrorMessage('Full name must be at least 2 characters.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: trimmedName },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/pending`,
        },
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      if (data.session) {
        await refreshMe();
        router.push('/pending');
        router.refresh();
        return;
      }
      setConfirmationSent(true);
    } catch {
      setErrorMessage('Unable to create account right now. Please try again.');
    } finally {
      setSubmitting(false);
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
                Request Ministry Access
              </h1>
              <p className="text-xs text-[var(--tacc-text-muted)]">
                Admin Approval Required
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>

        {demoMode ? (
          <>
            <p className="text-sm text-[var(--tacc-text-muted)]">
              Self-registered accounts enter the{' '}
              <code className="rounded bg-[var(--tacc-surface-muted)] px-1.5 py-0.5 text-xs">
                pending_approval
              </code>{' '}
              queue until a Ministry Admin approves and assigns your Music,
              Production, or Ushering team positions. Set{' '}
              <code className="rounded bg-[var(--tacc-surface-muted)] px-1 py-0.5 text-xs">
                NEXT_PUBLIC_DEMO_MODE=false
              </code>{' '}
              to enable live Supabase registration.
            </p>

            <div className="mt-6 flex flex-col gap-3">
              <Link
                href="/pending"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#F15A24] px-4 py-2.5 text-center text-sm font-semibold text-[#121214] transition hover:bg-[#FBB03B]"
              >
                Preview Pending Approval Screen
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--tacc-border)] px-4 py-2.5 text-center text-sm font-medium transition hover:border-[#F15A24]"
              >
                Back to Sign In
              </Link>
            </div>
          </>
        ) : confirmationSent ? (
          <div className="flex flex-col gap-4">
            <div
              role="status"
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-[var(--tacc-text)]"
            >
              <p className="font-semibold text-emerald-400">
                Check your email inbox
              </p>
              <p className="mt-1 text-xs text-[var(--tacc-text-muted)]">
                We sent a confirmation link to{' '}
                <strong className="text-[var(--tacc-text)]">
                  {email.trim()}
                </strong>
                . Once confirmed, your account will enter the{' '}
                <code className="rounded bg-[var(--tacc-surface-muted)] px-1 py-0.5">
                  pending_approval
                </code>{' '}
                queue for Ministry Admin review.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--tacc-border)] px-4 py-2.5 text-center text-sm font-medium transition hover:border-[#F15A24]"
            >
              Back to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
            <p className="text-xs text-[var(--tacc-text-muted)]">
              New accounts start in{' '}
              <code className="rounded bg-[var(--tacc-surface-muted)] px-1 py-0.5">
                pending_approval
              </code>{' '}
              until a Ministry Admin approves and assigns your positions.
            </p>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-red-600/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-[var(--tacc-danger-text)]"
              >
                {errorMessage}
              </div>
            )}

            <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--tacc-text)]">
              <span>Full Name</span>
              <input
                type="text"
                name="fullName"
                autoComplete="name"
                required
                minLength={2}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder="Juan Dela Cruz"
                className="min-h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-bg)] px-3 text-sm text-[var(--tacc-text)] placeholder:text-[var(--tacc-text-muted)] focus:border-[#F15A24] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--tacc-text)]">
              <span>Email</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@tacc.church"
                className="min-h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-bg)] px-3 text-sm text-[var(--tacc-text)] placeholder:text-[var(--tacc-text-muted)] focus:border-[#F15A24] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--tacc-text)]">
              <span>Password</span>
              <input
                type="password"
                name="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                className="min-h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-bg)] px-3 text-sm text-[var(--tacc-text)] placeholder:text-[var(--tacc-text-muted)] focus:border-[#F15A24] focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#F15A24] px-4 py-2.5 text-sm font-semibold text-[#121214] transition hover:bg-[#FBB03B] disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Request Access'}
            </button>

            <Link
              href="/login"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--tacc-border)] px-4 py-2.5 text-center text-sm font-medium transition hover:border-[#F15A24]"
            >
              Back to Sign In
            </Link>
          </form>
        )}
      </div>
    </main>
  );
}
