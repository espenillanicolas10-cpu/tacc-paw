'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

export default function SignupPage() {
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

        <p className="text-sm text-[var(--tacc-text-muted)]">
          Self-registered accounts enter the{' '}
          <code className="rounded bg-[var(--tacc-surface-muted)] px-1.5 py-0.5 text-xs">
            pending_approval
          </code>{' '}
          queue until a Ministry Admin approves and assigns your Music,
          Production, or Ushering team positions. Invite links activate in Slice
          1.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <Link
            href="/pending"
            className="w-full rounded-lg bg-[#F15A24] px-4 py-2.5 text-center text-sm font-semibold text-[#121214] transition hover:bg-[#FBB03B]"
          >
            Preview Pending Approval Screen
          </Link>
          <Link
            href="/login"
            className="w-full rounded-lg border border-[var(--tacc-border)] px-4 py-2.5 text-center text-sm font-medium transition hover:border-[#F15A24]"
          >
            Back to Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}
