'use client';

import Image from 'next/image';
import Link from 'next/link';
import { DemoRoleSwitcher } from '@/components/layout/DemoRoleSwitcher';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

export default function PendingApprovalPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--tacc-bg)] p-6">
      <div className="w-full max-w-md rounded-2xl border border-[#FBB03B]/40 bg-[var(--tacc-surface)] p-8 text-center">
        <div className="mb-4 flex justify-end">
          <ThemeToggle />
        </div>
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#121214] p-3 ring-1 ring-[#FBB03B]/40">
          <Image
            src="/tacc-logo.png"
            alt="TACC Flame Torch logo"
            width={40}
            height={40}
            priority
          />
        </div>
        <span className="inline-flex rounded-full bg-[#FBB03B]/15 px-3 py-1 text-xs font-semibold text-[#FBB03B]">
          Pending Admin Approval
        </span>
        <h1 className="mt-4 text-2xl font-bold">Almost in!</h1>
        <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
          A Ministry Admin needs to approve your account and assign your team
          positions (Music, Production, or Ushering) before you can view
          schedules and songs.
        </p>

        <div className="mt-6 rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)] p-4 text-left">
          <DemoRoleSwitcher />
        </div>

        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/"
            className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
          >
            Back to Workspace
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm font-medium hover:border-[#F15A24]"
          >
            Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}
