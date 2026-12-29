'use client';

import { DEMO_PERSONAS, type DemoPersona } from '@paw/shared';
import { useApp } from '@/components/providers/AppProvider';
import { isDemoModeClientEnabled } from '@/lib/supabase/config';

const PERSONA_LABELS: Record<DemoPersona, string> = {
  admin: 'Ministry Admin',
  music_lead: 'Music Lead',
  production_lead: 'Production Lead',
  ushering_lead: 'Ushering Lead',
  member: 'Member',
  pending: 'Pending User',
};

export function DemoRoleSwitcher({ compact = false }: { compact?: boolean }) {
  const { me, loading, switchDemoPersona } = useApp();
  const activePersona = me?.demoPersona ?? 'admin';

  if (!isDemoModeClientEnabled() || (me && me.mode !== 'demo')) {
    return null;
  }

  return (
    <label className="flex flex-col gap-1 text-xs">
      {!compact && (
        <span className="flex items-center gap-1.5 font-semibold tracking-wider text-[var(--tacc-amber-text)] uppercase">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: 'var(--tacc-gradient-flame)' }}
          />
          Demo Persona
        </span>
      )}
      <select
        aria-label="Switch demo persona"
        value={activePersona}
        disabled={loading}
        onChange={(event) => {
          void switchDemoPersona(event.target.value as DemoPersona);
        }}
        className="min-h-11 w-full rounded-lg border border-[var(--tacc-border)] bg-[var(--tacc-surface)] px-2.5 py-2 text-base font-medium text-[var(--tacc-text)] focus:border-[#F15A24] focus:outline-none disabled:opacity-60 md:min-h-9 md:py-1.5 md:text-xs"
      >
        {DEMO_PERSONAS.map((persona) => (
          <option key={persona} value={persona}>
            {PERSONA_LABELS[persona]}
          </option>
        ))}
      </select>
    </label>
  );
}
