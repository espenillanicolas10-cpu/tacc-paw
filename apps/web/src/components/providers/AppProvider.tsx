'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  apiErrorResponseSchema,
  meResponseSchema,
  notificationsListResponseSchema,
  offlineSnapshotResponseSchema,
  type ApiErrorCode,
  type DemoPersona,
  type MeData,
  type OfflineSnapshotData,
  type RbacActor,
  type ThemePreference,
} from '@paw/shared';
import { loadOfflineSnapshot, saveOfflineSnapshot } from '@/lib/offline/db';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';
import { isDemoModeClientEnabled } from '@/lib/supabase/config';

const THEME_STORAGE_KEY = 'paw_theme';
const DEMO_COOKIE_NAME = 'paw_demo_persona';

interface AppContextValue {
  me: MeData | null;
  actor: RbacActor | null;
  loading: boolean;
  error: string | null;
  authErrorCode: ApiErrorCode | 'NETWORK_ERROR' | null;
  theme: ThemePreference;
  isOnline: boolean;
  unreadCount: number;
  lastSyncedAt: string | null;
  syncingOffline: boolean;
  toggleTheme: () => void;
  switchDemoPersona: (persona: DemoPersona) => Promise<void>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  syncOfflineSnapshot: () => Promise<OfflineSnapshotData | null>;
}

const AppContext = createContext<AppContextValue | null>(null);

function applyThemeClass(theme: ThemePreference) {
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<
    ApiErrorCode | 'NETWORK_ERROR' | null
  >(null);
  const [theme, setTheme] = useState<ThemePreference>('dark');
  const [isOnline, setIsOnline] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncingOffline, setSyncingOffline] = useState(false);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/notifications?unreadOnly=true', {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const parsed = notificationsListResponseSchema.parse(await res.json());
      setUnreadCount(parsed.data.unreadCount);
    } catch {
      // Ignore when offline
    }
  }, []);

  const syncOfflineSnapshot = useCallback(async () => {
    setSyncingOffline(true);
    try {
      const res = await fetch('/api/v1/offline/upcoming?days=14', {
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const parsed = offlineSnapshotResponseSchema.parse(await res.json());
      await saveOfflineSnapshot(parsed.data);
      setLastSyncedAt(parsed.data.syncedAt);
      return parsed.data;
    } catch {
      const cached = await loadOfflineSnapshot();
      if (cached) setLastSyncedAt(cached.syncedAt);
      return cached;
    } finally {
      setSyncingOffline(false);
    }
  }, []);

  const fetchMe = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAuthErrorCode(null);
    try {
      const response = await fetch('/api/v1/me', { cache: 'no-store' });
      let json: unknown = null;
      try {
        json = await response.json();
      } catch {
        json = null;
      }
      if (!response.ok) {
        const parsedErr = apiErrorResponseSchema.safeParse(json);
        setMe(null);
        setUnreadCount(0);
        if (parsedErr.success) {
          setAuthErrorCode(parsedErr.data.error.code);
          setError(parsedErr.data.error.message);
        } else {
          setAuthErrorCode(
            response.status === 401
              ? 'UNAUTHENTICATED'
              : response.status === 403
                ? 'ACCOUNT_SUSPENDED'
                : 'INTERNAL_ERROR',
          );
          setError('Sign in required to access ministry workspace.');
        }
        return;
      }
      const parsed = meResponseSchema.parse(json);
      setMe(parsed.data);
      if (parsed.data.profile.status === 'suspended') {
        setAuthErrorCode('ACCOUNT_SUSPENDED');
        setUnreadCount(0);
      } else if (parsed.data.profile.status === 'active') {
        setAuthErrorCode(null);
        void refreshUnreadCount();
        void syncOfflineSnapshot();
      } else {
        setAuthErrorCode(null);
        setUnreadCount(0);
      }
    } catch {
      setAuthErrorCode('NETWORK_ERROR');
      setError('Unable to load account profile. Check your connection or retry.');
      const cached = await loadOfflineSnapshot();
      if (cached) setLastSyncedAt(cached.syncedAt);
    } finally {
      setLoading(false);
    }
  }, [refreshUnreadCount, syncOfflineSnapshot]);

  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      const initial: ThemePreference = saved === 'light' ? 'light' : 'dark';
      setTheme(initial);
      applyThemeClass(initial);
    } catch {
      applyThemeClass('dark');
    }

    void fetchMe();
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [fetchMe]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemePreference = prev === 'dark' ? 'light' : 'dark';
      applyThemeClass(next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      if (me?.profile.status === 'active') {
        void fetch('/api/v1/me/preferences', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ preferredTheme: next }),
        }).catch(() => undefined);
      }
      return next;
    });
  }, [me?.profile.status]);

  const switchDemoPersona = useCallback(
    async (persona: DemoPersona) => {
      document.cookie = `${DEMO_COOKIE_NAME}=${encodeURIComponent(persona)}; path=/; max-age=2592000; SameSite=Lax`;
      await fetchMe();
    },
    [fetchMe],
  );

  const signOut = useCallback(async () => {
    if (!isDemoModeClientEnabled() || me?.mode === 'supabase') {
      try {
        const supabase = createBrowserSupabaseClient();
        await supabase.auth.signOut();
      } catch {
        // Proceed to refresh state even if remote signOut encountered a transient error.
      }
    } else {
      document.cookie = `${DEMO_COOKIE_NAME}=anonymous; path=/; max-age=2592000; SameSite=Lax`;
    }
    setMe(null);
    setUnreadCount(0);
    await fetchMe();
  }, [fetchMe, me?.mode]);

  const actor = useMemo<RbacActor | null>(() => {
    if (!me) return null;
    return {
      id: me.profile.id,
      role: me.profile.role,
      status: me.profile.status,
      ledTeamIds: me.ledTeamIds,
      ledTeamSlugs: me.ledTeamSlugs,
    };
  }, [me]);

  const value = useMemo<AppContextValue>(
    () => ({
      me,
      actor,
      loading,
      error,
      authErrorCode,
      theme,
      isOnline,
      unreadCount,
      lastSyncedAt,
      syncingOffline,
      toggleTheme,
      switchDemoPersona,
      signOut,
      refreshMe: fetchMe,
      refreshUnreadCount,
      syncOfflineSnapshot,
    }),
    [
      me,
      actor,
      loading,
      error,
      authErrorCode,
      theme,
      isOnline,
      unreadCount,
      lastSyncedAt,
      syncingOffline,
      toggleTheme,
      switchDemoPersona,
      signOut,
      fetchMe,
      refreshUnreadCount,
      syncOfflineSnapshot,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside <AppProvider>.');
  }
  return ctx;
}
