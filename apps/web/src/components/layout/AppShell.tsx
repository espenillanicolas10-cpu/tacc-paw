'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '@/components/providers/AppProvider';
import { useDialogBehavior } from '@/lib/ui/useDialogBehavior';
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

const MORE_NAV_ITEMS = NAV_ITEMS.filter((item) => !item.mobile);

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    me,
    loading,
    error,
    authErrorCode,
    isOnline,
    unreadCount,
    lastSyncedAt,
    refreshMe,
    signOut,
  } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreSheetRef = useRef<HTMLDivElement | null>(null);
  const moreCloseBtnRef = useRef<HTMLButtonElement | null>(null);

  const isPending = me?.profile.status === 'pending_approval';
  const isSuspended =
    me?.profile.status === 'suspended' || authErrorCode === 'ACCOUNT_SUSPENDED';
  const isUnauthenticated =
    !loading && !me && authErrorCode === 'UNAUTHENTICATED';
  const hasProfileLoadError =
    !loading && !me && !isUnauthenticated && !isSuspended && Boolean(error);
  const moreActive = MORE_NAV_ITEMS.some((item) =>
    pathname.startsWith(item.href),
  );

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useDialogBehavior({
    open: moreOpen,
    containerRef: moreSheetRef,
    initialFocusRef: moreCloseBtnRef,
    onEscape: () => setMoreOpen(false),
  });

  return (
    <div className="min-h-screen bg-[var(--tacc-bg)] text-[var(--tacc-text)]">
      {/* Desktop Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-3 rounded-lg px-3 py-2">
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
                className="rounded px-1.5 py-0.5 text-xs font-bold tracking-wider text-black"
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
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-10 items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#F15A24]/15 text-[var(--tacc-accent-text)] ring-1 ring-[#F15A24]/35'
                    : 'text-[var(--tacc-text-muted)] hover:bg-[var(--tacc-surface-muted)] hover:text-[var(--tacc-text)]'
                }`}
              >
                <span>{item.label}</span>
                <span className="flex items-center gap-1.5">
                  {item.href === '/notifications' && unreadCount > 0 && (
                    <span className="rounded-full bg-[#B91C1C] px-2 py-0.5 text-xs font-bold text-white tabular-nums dark:bg-[#DC2626]">
                      {unreadCount}
                    </span>
                  )}
                  {active && (
                    <span
                      aria-hidden="true"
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
          {me?.mode === 'supabase' ? (
            <div className="flex flex-col gap-2 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-bg)]/60 p-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--tacc-text)]">
                  {me.profile.fullName}
                </p>
                <p className="truncate text-[11px] capitalize text-[var(--tacc-text-muted)]">
                  {me.profile.role.replace('_', ' ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-[var(--tacc-border)] px-3 py-1.5 text-xs font-semibold text-[var(--tacc-text)] transition-colors hover:border-[#F15A24] hover:text-[var(--tacc-accent-text)]"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <DemoRoleSwitcher />
          )}
          <div className="flex items-center justify-between gap-2">
            <ThemeToggle />
            {me?.mode !== 'supabase' && (
              <Link
                href="/login"
                className="inline-flex min-h-8 items-center rounded-md px-2 text-xs font-medium text-[var(--tacc-text-muted)] transition-colors hover:bg-[var(--tacc-surface-muted)] hover:text-[var(--tacc-accent-text)]"
              >
                Auth Pages
              </Link>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[var(--tacc-border)] bg-[var(--tacc-surface)]/95 px-4 py-3 backdrop-blur md:hidden">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 py-1">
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
          {me?.mode === 'supabase' ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-3 text-xs font-semibold text-[var(--tacc-text)] hover:border-[#F15A24]"
            >
              Sign Out
            </button>
          ) : (
            <div className="w-36">
              <DemoRoleSwitcher compact />
            </div>
          )}
          <ThemeToggle />
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 py-6 pb-28 md:ml-64 md:px-8 md:py-8 md:pb-10">
        {!isOnline && (
          <div
            role="status"
            className="no-print mx-auto mb-4 max-w-5xl rounded-xl border border-[#FBB03B]/50 bg-[#FBB03B]/15 px-4 py-2.5 text-xs font-medium text-[var(--tacc-amber-text)]"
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
            <span className="inline-flex rounded-full bg-[#FBB03B]/15 px-3 py-1 text-xs font-semibold text-[var(--tacc-amber-text)]">
              Approval Gate Active
            </span>
            <h1 className="mt-4 text-2xl font-bold">
              Waiting for Admin Approval
            </h1>
            <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
              Hi{' '}
              <strong className="text-[var(--tacc-text)]">
                {me.profile.fullName}
              </strong>
              , your account status is{' '}
              <code className="rounded bg-[var(--tacc-surface-muted)] px-1.5 py-0.5 text-xs">
                pending_approval
              </code>
              . A Ministry Admin must approve your access before schedules,
              songs, and team directories unlock.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/pending"
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm font-medium hover:border-[#F15A24]"
              >
                Open Pending Page
              </Link>
              {me?.mode === 'supabase' ? (
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
                >
                  Sign Out
                </button>
              ) : (
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
                >
                  Switch / Sign In
                </Link>
              )}
            </div>
          </div>
        ) : isSuspended ? (
          <div
            role="alert"
            className="mx-auto max-w-xl rounded-2xl border border-red-600/40 bg-[var(--tacc-surface)] p-8 text-center"
          >
            <span className="inline-flex rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-[var(--tacc-danger-text)]">
              Account Suspended
            </span>
            <h1 className="mt-4 text-2xl font-bold">Access Suspended</h1>
            <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
              Your TACC Worship &amp; Services account is currently suspended.
              Please contact a Ministry Admin if you believe this is an error.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {me?.mode === 'supabase' ? (
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
                >
                  Sign Out
                </button>
              ) : (
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
                >
                  Switch / Sign In
                </Link>
              )}
            </div>
          </div>
        ) : isUnauthenticated ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-8 text-center">
            <h1 className="text-2xl font-bold">Sign In Required</h1>
            <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">
              Sign in to access TACC Worship &amp; Services schedules, rosters,
              and rehearsal charts.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-5 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
              >
                Go to Sign In
              </Link>
            </div>
          </div>
        ) : hasProfileLoadError ? (
          <div
            role="alert"
            className="mx-auto max-w-xl rounded-2xl border border-red-600/40 bg-[var(--tacc-surface)] p-8 text-center"
          >
            <h1 className="text-2xl font-bold">Could Not Load Workspace</h1>
            <p className="mt-2 text-sm text-[var(--tacc-text-muted)]">{error}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => void refreshMe()}
                className="inline-flex min-h-11 items-center rounded-lg bg-[#F15A24] px-4 py-2 text-sm font-semibold text-[#121214] hover:bg-[#FBB03B]"
              >
                Retry
              </button>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-lg border border-[var(--tacc-border)] px-4 py-2 text-sm font-medium hover:border-[#F15A24]"
              >
                Switch / Sign In
              </Link>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl min-w-0">{children}</div>
        )}
      </main>

      {/* Mobile "More" Sheet */}
      {moreOpen && (
        <div
          className="no-print fixed inset-0 z-40 flex items-end bg-black/60 md:hidden"
          onClick={() => setMoreOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="More navigation links"
        >
          <div
            ref={moreSheetRef}
            className="w-full rounded-t-2xl border-t border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-bold">More Pages</span>
              <button
                ref={moreCloseBtnRef}
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--tacc-text-muted)] hover:bg-[var(--tacc-surface-muted)] hover:text-[var(--tacc-text)]"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <nav className="flex flex-col gap-1.5" aria-label="More pages">
              {MORE_NAV_ITEMS.map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-12 items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-[#F15A24]/15 text-[var(--tacc-accent-text)] ring-1 ring-[#F15A24]/35'
                        : 'bg-[var(--tacc-surface-muted)]/60 text-[var(--tacc-text)] hover:bg-[var(--tacc-surface-muted)]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {item.href === '/notifications' && unreadCount > 0 && (
                      <span className="rounded-full bg-[#B91C1C] px-2 py-0.5 text-xs font-bold text-white tabular-nums dark:bg-[#DC2626]">
                        {unreadCount}
                      </span>
                    )}
                  </Link>
                );
              })}
              <Link
                href="/login"
                className="flex min-h-12 items-center justify-between rounded-xl border border-[var(--tacc-border)] px-4 py-3 text-sm font-medium text-[var(--tacc-text-muted)] hover:text-[var(--tacc-text)]"
              >
                <span>Auth Pages (Sign In / Switch)</span>
              </Link>
            </nav>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed inset-x-0 bottom-0 z-20 flex items-center justify-around gap-0.5 border-t border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"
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
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-11 min-w-11 flex-1 items-center justify-center rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#F15A24]/15 text-[var(--tacc-accent-text)]'
                  : 'text-[var(--tacc-text-muted)]'
              }`}
            >
              {item.short}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          aria-label="More pages"
          className={`relative inline-flex min-h-11 min-w-11 flex-1 items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
            moreActive || moreOpen
              ? 'bg-[#F15A24]/15 text-[var(--tacc-accent-text)]'
              : 'text-[var(--tacc-text-muted)]'
          }`}
        >
          <span>More</span>
          {unreadCount > 0 && (
            <span
              aria-label={`${unreadCount} unread alerts`}
              className="h-2 w-2 rounded-full bg-[#B91C1C] dark:bg-[#F87171]"
            />
          )}
        </button>
      </nav>
    </div>
  );
}
