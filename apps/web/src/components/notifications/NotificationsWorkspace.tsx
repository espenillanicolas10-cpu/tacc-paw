'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  notificationsListResponseSchema,
  type NotificationItem,
} from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { loadOfflineSnapshot } from '@/lib/offline/db';

export function NotificationsWorkspace() {
  const {
    actor,
    me,
    isOnline,
    lastSyncedAt,
    syncingOffline,
    refreshMe,
    refreshUnreadCount,
    syncOfflineSnapshot,
  } = useApp();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [cachedStats, setCachedStats] = useState<{
    services: number;
    runOfShows: number;
    songs: number;
  } | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [notice, setNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (!actor || actor.status !== 'active') return;
    try {
      const res = await fetch('/api/v1/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const parsed = notificationsListResponseSchema.parse(await res.json());
      setItems(parsed.data.items);
      setUnreadCount(parsed.data.unreadCount);
    } catch {
      // Offline fallback
    }
  }, [actor]);

  const loadCacheStats = useCallback(async () => {
    const cached = await loadOfflineSnapshot();
    if (cached) {
      setCachedStats({
        services: cached.services.length,
        runOfShows: cached.runOfShows.length,
        songs: cached.songs.length,
      });
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
    void loadCacheStats();
  }, [loadNotifications, loadCacheStats, me?.profile.id, me?.profile.role]);

  async function markRead(ids?: string[], all = false) {
    setBusy(true);
    try {
      const res = await fetch('/api/v1/notifications/mark-read', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(all ? { all: true } : { ids }),
      });
      if (res.ok) {
        await loadNotifications();
        await refreshUnreadCount();
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleAlertPreference(field: 'emailAlerts' | 'pushAlerts') {
    if (!me) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/me/preferences', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ [field]: !me.profile[field] }),
      });
      if (res.ok) {
        await refreshMe();
        setNotice({ type: 'success', text: 'Notification preference updated.' });
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleBrowserPush() {
    setBusy(true);
    try {
      const demoEndpoint = `https://demo-push.tacc.local/sub/${me?.profile.id ?? 'device'}`;
      if (!pushSubscribed) {
        const res = await fetch('/api/v1/push/subscribe', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            endpoint: demoEndpoint,
            keys: {
              p256dh: 'demo_p256dh_key_value_1234',
              auth: 'demo_auth_key_1234',
            },
            userAgent:
              typeof navigator !== 'undefined'
                ? navigator.userAgent.slice(0, 120)
                : null,
          }),
        });
        if (res.ok) {
          setPushSubscribed(true);
          setNotice({
            type: 'success',
            text: 'Browser Web Push subscription enabled (Demo Mode).',
          });
        }
      } else {
        const res = await fetch('/api/v1/push/subscribe', {
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ endpoint: demoEndpoint }),
        });
        if (res.ok) {
          setPushSubscribed(false);
          setNotice({ type: 'success', text: 'Browser Web Push disabled.' });
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSync() {
    const bundle = await syncOfflineSnapshot();
    if (bundle) {
      setCachedStats({
        services: bundle.services.length,
        runOfShows: bundle.runOfShows.length,
        songs: bundle.songs.length,
      });
      setNotice({
        type: 'success',
        text: `Synced ${bundle.services.length} services, ${bundle.runOfShows.length} run-of-show timelines, and ${bundle.songs.length} songs for offline use.`,
      });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold tracking-wider text-[#FBB03B] uppercase">
            Slice 6 · Alerts &amp; Offline PWA
          </span>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Notifications &amp; Offline Sync
          </h1>
          <p className="mt-1 text-sm text-[var(--tacc-text-muted)]">
            Manage in-app alerts, Web Push &amp; email preferences, and your
            offline Sunday snapshot cache.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void markRead(undefined, true)}
            className="rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-4 py-2 text-xs font-semibold hover:border-[#F15A24]"
          >
            Mark All Read ({unreadCount})
          </button>
        )}
      </header>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
              : 'border-[#E52521]/40 bg-[#E52521]/10 text-[#E52521]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">In-App Inbox</h2>
            <span className="text-xs text-[var(--tacc-text-muted)]">
              {unreadCount} unread
            </span>
          </div>

          {items.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--tacc-text-muted)]">
              You&apos;re all caught up!
            </p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2.5">
              {items.map((item) => {
                const isUnread = item.readAt === null;
                return (
                  <li
                    key={item.id}
                    className={`rounded-lg border p-3.5 text-sm ${
                      isUnread
                        ? 'border-[#F15A24]/40 bg-[#F15A24]/5'
                        : 'border-[var(--tacc-border)] bg-[var(--tacc-surface-muted)]/40 opacity-80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {isUnread && (
                            <span className="mr-2 inline-block h-2 w-2 rounded-full bg-[#F15A24]" />
                          )}
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--tacc-text-muted)]">
                          {item.body}
                        </p>
                      </div>
                      {isUnread && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void markRead([item.id])}
                          className="shrink-0 text-[11px] font-medium text-[#FBB03B] hover:underline"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    {item.linkUrl && (
                      <Link
                        href={item.linkUrl}
                        className="mt-2 inline-block text-xs font-medium text-[#F15A24] hover:underline"
                      >
                        Open →
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="flex flex-col gap-4">
          <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
            <h2 className="text-sm font-bold">Offline Sunday Cache</h2>
            <p className="mt-1 text-xs text-[var(--tacc-text-muted)]">
              Status:{' '}
              <strong
                className={isOnline ? 'text-emerald-400' : 'text-[#FBB03B]'}
              >
                {isOnline ? 'Online' : 'Offline Mode'}
              </strong>
            </p>
            {lastSyncedAt && (
              <p className="mt-1 text-[11px] text-[var(--tacc-text-muted)]">
                Last synced: {new Date(lastSyncedAt).toLocaleString()}
              </p>
            )}
            {cachedStats && (
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded bg-[var(--tacc-surface-muted)] p-2">
                  <div className="font-bold">{cachedStats.services}</div>
                  <div className="text-[10px] text-[var(--tacc-text-muted)]">
                    Services
                  </div>
                </div>
                <div className="rounded bg-[var(--tacc-surface-muted)] p-2">
                  <div className="font-bold">{cachedStats.runOfShows}</div>
                  <div className="text-[10px] text-[var(--tacc-text-muted)]">
                    Timelines
                  </div>
                </div>
                <div className="rounded bg-[var(--tacc-surface-muted)] p-2">
                  <div className="font-bold">{cachedStats.songs}</div>
                  <div className="text-[10px] text-[var(--tacc-text-muted)]">
                    Songs
                  </div>
                </div>
              </div>
            )}
            <button
              type="button"
              disabled={syncingOffline}
              onClick={() => void handleManualSync()}
              className="mt-4 w-full rounded-lg bg-[#F15A24] px-3 py-2 text-xs font-semibold text-[#121214] hover:bg-[#FBB03B] disabled:opacity-50"
            >
              {syncingOffline ? 'Syncing...' : 'Sync Upcoming 14 Days Now'}
            </button>
          </div>

          <div className="rounded-xl border border-[var(--tacc-border)] bg-[var(--tacc-surface)] p-5">
            <h2 className="text-sm font-bold">Alert Channels</h2>
            <div className="mt-3 flex flex-col gap-2.5 text-xs">
              <label className="flex items-center justify-between">
                <span>Email Alerts (Resend)</span>
                <input
                  type="checkbox"
                  checked={me?.profile.emailAlerts ?? false}
                  onChange={() => void toggleAlertPreference('emailAlerts')}
                />
              </label>
              <label className="flex items-center justify-between">
                <span>Push Alerts</span>
                <input
                  type="checkbox"
                  checked={me?.profile.pushAlerts ?? false}
                  onChange={() => void toggleAlertPreference('pushAlerts')}
                />
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleBrowserPush()}
                className={`mt-2 w-full rounded-lg px-3 py-2 font-semibold ${
                  pushSubscribed
                    ? 'border border-[#E52521]/40 text-[#E52521]'
                    : 'border border-[#FBB03B]/40 bg-[#FBB03B]/15 text-[#FBB03B]'
                }`}
              >
                {pushSubscribed
                  ? 'Disable Browser Push'
                  : 'Enable Browser Push'}
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
