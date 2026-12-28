'use client';

import Image from 'next/image';
import Link from 'next/link';
import { DemoRoleSwitcher } from '@/components/layout/DemoRoleSwitcher';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

export default function LoginPage() {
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

        <div className="rounded-xl border border-[#FBB03B]/30 bg-[#FBB03B]/10 p-4 text-xs text-[var(--tacc-text)]">
          <p className="font-semibold text-[#FBB03B]">Local Demo Mode Active</p>
          <p className="mt-1 text-[var(--tacc-text-muted)]">
            Supabase Auth (Email/Password + Google OAuth) connects once live
            environment keys are configured. Pick a persona below to explore
            immediately:
          </p>
          <div className="mt-3">
            <DemoRoleSwitcher />
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          <Link
            href="/"
            className="w-full rounded-lg bg-[#F15A24] px-4 py-2.5 text-center text-sm font-semibold text-[#121214] transition hover:bg-[#FBB03B]"
          >
            Continue to Workspace
          </Link>
          <Link
            href="/signup"
            className="w-full rounded-lg border border-[var(--tacc-border)] px-4 py-2.5 text-center text-sm font-medium transition hover:border-[#F15A24]"
          >
            New volunteer? Request Access
          </Link>
        </div>
      </div>
    </main>
  );
}
