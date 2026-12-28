'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useApp } from '@/components/providers/AppProvider';
import { DemoRoleSwitcher } from './DemoRoleSwitcher';
import { ThemeToggle } from './ThemeToggle';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', short: 'Home', mobile: true },
  { href: '/services', label: 'Services', short: 'Services', mobile: true },
  { href: '/songs', label: 'Songs & Hub', short: 'Songs', mobile: true },
  { href: '/availability', label: 'Availability', short: 'Swaps', mobile: true },
  { href: '/templates', label: 'Templates', short: 'Templates', mobile: false },
  { href: '/team', label: 'Team & Roles', short: 'Team', mobile: true },
  { href: '/notifications', label: 'Alerts', short: 'Alerts', mobile: false },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { me, loading, isOnline, unreadCount, lastSyncedAt } = useApp();

  const isPending = me?.profile.status === 'pending_approval';

  return (
    <div className="min-h-screen bg-[var(--tacc-bg)] text-[var(--tacc-text)]">
      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-3 p-2">
          <div className="shrink-0 rounded-xl bg-[#121214] p-2 ring-1 ring-[var(--tacc-border)]">
            <Image
              src="/tacc-logo.png"
              alt="TACC Flame Torch logo"
              width={36}
              height={36}
              priority
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate font-semibold tracking-tight">TACC</span>
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-[#121214]"
                style={{ background: 'var(--tacc-gradient-flame)' }}
              >
                PAW
              </span>
            </div>
            <p className="truncate text-xs text-[var(--tacc-text-muted)]">
              Worship &amp; Services
            </p>
          </div>
        </Link>

        <nav className="flex flex-1 flex-col gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-[#F15A24]/15 text-[#F15A24] ring-1 ring-[#F15A24]/30'
                    : 'text-[var(--tacc-text-muted)] hover:bg-[var(--tacc-surface-muted)] hover:text-[var(--tacc-text)]'
                }`}
              >
                <span>{item.label}</span>
                <span className="flex items-center gap-1.5">
                  {item.href === '/notifications' && unreadCount > 0 && (
                    <span className="rounded-full bg-[#E52521] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                  {active && (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: 'var(--tacc-gradient-flame)' }}
                    />
                  )}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 flex flex-col gap-3 border-t border-[var(--tacc-border)] pt-4">
          <DemoRoleSwitcher />
          <div className="flex items-center justify-between">
            <ThemeToggle />
            <Link
              href="/login"
              className="text-xs font-medium text-[var(--tacc-text-muted)] hover:text-[#F15A24]"
            >
              Auth Pages
            </Link>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[var(--tacc-border)] bg-[var(--tacc-surface)]/95 px-4 py-3 backdrop-blur md:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="rounded-lg bg-[#121214] p-1.5 ring-1 ring-[var(--tacc-border)]">
            <Image
              src="/tacc-logo.png"
              alt="TACC Flame Torch logo"
              width={24}
              height={24}
              priority
            />
          </div>
          <span className="text-sm font-bold">PAW</span>
        </Link>
        <div className="flex items-center gap-2">
          <div className="w-36">
            <DemoRoleSwitcher compact />
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 py-6 pb-24 md:ml-64 md:px-8 md:py-8 md:pb-10">
        {!isOnline && (
          <div
            role="status"
            className="no-print mx-auto mb-4 max-w-5xl rounded-xl border border-[#FBB03B]/50 bg-[#FBB03B]/15 px-4 py-2.5 text-xs font-medium text-[#FBB03B]"
          >
            Offline Mode — serving cached Sunday lineups, run-of-show, and chord
            charts
            {lastSyncedAt
              ? ` (last synced ${new Date(lastSyncedAt).toLocaleString()}).`
              : '.'}
          </div>
        )}
        {loading && !me ? (
          <div className="mx-auto max-w-5xl rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-sm text-[var(--tacc-text-muted)]">
            Loading TACC Worship &amp; Services workspace...
          </div>
        ) : isPending ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-[#FBB03B]/40 bg-[var(--tacc-surface)] p-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#121214] p-2.5 ring-1 ring-[#FBB03B]/40">
              <Image
                src="/tacc-logo.png"
                alt="TACC Flame Torch logo"
                width={40}
                height={40}
              />
            </div>
            <span className="inline-flex rounded-full bg-[#FBB03B]/15 px-3 py-1 text-xs font-semibold text-[#FBB03B]">
              Approval Gate Active
            </span>
            <h1 className="mt-4 text-2xl font-bold">
              Waiting for Admin Approval
            </h1>
            <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
              Hi <strong className="text-[var(--tacc-text)]">{me.profile.fullName}</strong>, your account status is{' '}
              <code className="rounded bg-[var(--tacc-surface-muted)] px-1.5 py-0.5 text-xs">
                pending_approval
              </code>
              . A Ministry Admin must approve your access before schedules,
              songs, and team directories unlock.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/pending"
                className="rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm font-medium hover:border-[#F15A24]"
              >
                Open Pending Page
              </Link>
              <Link
                href="/login"
                className="rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
              >
                Switch / Sign In
              </Link>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl">{children}</div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
      >
        {NAV_ITEMS.filter((item) => item.mobile).map((item) => {
          const active =
            item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-[#F15A24]/15 text-[#F15A24]'
                  : 'text-[var(--tacc-text-muted)]'
              }`}
            >
              {item.short}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
