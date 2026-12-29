'use client';

import { useApp } from '@/components/providers/AppProvider';

export function ThemeToggle() {
  const { theme, toggleTheme } = useApp();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-3 py-1.5 text-xs font-medium text-[var(--tacc-text)] transition hover:border-[#F15A24] md:min-h-9"
    >
      <span
        className="h-2.5 w-2.5 rounded-full"
        style={{
          background:
            theme === 'dark' ? '#FBB03B' : 'linear-gradient(135deg,#121214,#52525b)',
        }}
      />
      <span>{theme === 'dark' ? 'Dark' : 'Light'}</span>
    </button>
  );
}
