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
  meResponseSchema,
  type DemoPersona,
  type MeData,
  type RbacActor,
  type ThemePreference,
} from '@paw/shared';

const THEME_STORAGE_KEY = 'paw_theme';
const DEMO_COOKIE_NAME = 'paw_demo_persona';

interface AppContextValue {
  me: MeData | null;
  actor: RbacActor | null;
  loading: boolean;
  error: string | null;
  theme: ThemePreference;
  toggleTheme: () => void;
  switchDemoPersona: (persona: DemoPersona) => Promise<void>;
  refreshMe: () => Promise<void>;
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
  const [theme, setTheme] = useState<ThemePreference>('dark');

  const fetchMe = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/v1/me', { cache: 'no-store' });
      const json: unknown = await response.json();
      if (!response.ok) {
        setMe(null);
        setError('Sign in required to access ministry workspace.');
        return;
      }
      const parsed = meResponseSchema.parse(json);
      setMe(parsed.data);
    } catch {
      setError('Unable to load account profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      const initial: ThemePreference = saved === 'light' ? 'light' : 'dark';
      setTheme(initial);
      applyThemeClass(initial);
    } catch {
      applyThemeClass('dark');
    }
    void fetchMe();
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
        // Ignore storage errors in private browsing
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
      theme,
      toggleTheme,
      switchDemoPersona,
      refreshMe: fetchMe,
    }),
    [me, actor, loading, error, theme, toggleTheme, switchDemoPersona, fetchMe],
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
