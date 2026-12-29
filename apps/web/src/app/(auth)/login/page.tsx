'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { DemoRoleSwitcher } from '@/components/layout/DemoRoleSwitcher';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { useApp } from '@/components/providers/AppProvider';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { isDemoModeClientEnabled } from '@/lib/supabase/config';

export default function LoginPage() {
  const router = useRouter();
  const { refreshMe } = useApp();
  const demoMode = isDemoModeClientEnabled();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      await refreshMe();
      router.push('/');
      router.refresh();
    } catch {
      setErrorMessage('Unable to sign in right now. Check your connection.');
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
                TACC Worship &amp; Services
              </h1>
              <p className="text-xs text-[var(--tacc-text-muted)]">
                Sign in to PAW
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>

        {demoMode ? (
          <>
            <div className="rounded-xl border border-[#FBB03B]/30 bg-[#FBB03B]/10 p-4 text-xs text-[var(--tacc-text)]">
              <p className="font-semibold text-[var(--tacc-amber-text)]">
                Local Demo Mode Active
              </p>
              <p className="mt-1 text-[var(--tacc-text-muted)]">
                Set <code className="rounded bg-[var(--tacc-surface-muted)] px-1 py-0.5">NEXT_PUBLIC_DEMO_MODE=false</code>{' '}
                to switch to live Supabase Email/Password sign-in. Pick a
                persona below to explore immediately:
              </p>
              <div className="mt-3">
                <DemoRoleSwitcher />
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3">
              <Link
                href="/"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#F15A24] px-4 py-2.5 text-center text-sm font-semibold text-[#121214] transition hover:bg-[#FBB03B]"
              >
                Continue to Workspace
              </Link>
              <Link
                href="/signup"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--tacc-border)] px-4 py-2.5 text-center text-sm font-medium transition hover:border-[#F15A24]"
              >
                New volunteer? Request Access
              </Link>
            </div>
          </>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-4">
            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-red-600/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-[var(--tacc-danger-text)]"
              >
                {errorMessage}
              </div>
            )}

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
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                className="min-h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-bg)] px-3 text-sm text-[var(--tacc-text)] placeholder:text-[var(--tacc-text-muted)] focus:border-[#F15A24] focus:outline-none"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#F15A24] px-4 py-2.5 text-sm font-semibold text-[#121214] transition hover:bg-[#FBB03B] disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>

            <Link
              href="/signup"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-[var(--tacc-border)] px-4 py-2.5 text-center text-sm font-medium transition hover:border-[#F15A24]"
            >
              New volunteer? Request Access
            </Link>
          </form>
        )}
      </div>
    </main>
  );
}
