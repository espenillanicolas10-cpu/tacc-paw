import { describe, expect, it } from 'vitest';
import {
  DEMO_PERSONAS,
  demoPersonaSchema,
  meResponseSchema,
  updatePreferencesRequestSchema,
} from '../index';

describe('@paw/shared auth schemas', () => {
  it('validates all 6 demo personas', () => {
    expect(DEMO_PERSONAS).toHaveLength(6);
    for (const persona of DEMO_PERSONAS) {
      expect(demoPersonaSchema.parse(persona)).toBe(persona);
    }
    expect(demoPersonaSchema.safeParse('superadmin').success).toBe(false);
  });

  it('validates a complete /api/v1/me response envelope', () => {
    const now = new Date().toISOString();
    const parsed = meResponseSchema.parse({
      ok: true,
      data: {
        profile: {
          id: '20000000-0000-4000-8000-000000000001',
          email: 'admin@tacc.local',
          fullName: 'Pastor Daniel Reyes',
          phone: null,
          avatarUrl: null,
          role: 'ministry_admin',
          status: 'active',
          preferredTheme: 'dark',
          emailAlerts: true,
          pushAlerts: true,
          createdAt: now,
          updatedAt: now,
        },
        ledTeamIds: [],
        ledTeamSlugs: [],
        positions: [],
        mode: 'demo',
        demoPersona: 'admin',
      },
      meta: { requestId: 'req_me_01' },
    });

    expect(parsed.data.profile.role).toBe('ministry_admin');
  });

  it('rejects empty preferences update payloads and invalid themes', () => {
    expect(updatePreferencesRequestSchema.safeParse({}).success).toBe(false);
    expect(
      updatePreferencesRequestSchema.safeParse({ preferredTheme: 'sepia' })
        .success,
    ).toBe(false);
    expect(
      updatePreferencesRequestSchema.safeParse({ preferredTheme: 'light' })
        .success,
    ).toBe(true);
  });
});
