import { describe, expect, it } from 'vitest';
import type { Database } from '@paw/db';
import { meDataSchema, profileSchema } from '@paw/shared';
import { mapProfileRowToProfile, toIsoTimestamp } from './mappers';

const SAMPLE_PROFILE_ROW: Database['public']['Tables']['profiles']['Row'] = {
  id: '20000000-0000-4000-8000-000000000099',
  email: 'grace@tacc.church',
  full_name: 'Grace Santos',
  phone: '+63 917 555 0100',
  avatar_url: null,
  role: 'team_lead',
  status: 'active',
  preferred_theme: 'light',
  email_alerts: true,
  push_alerts: false,
  approved_by: '20000000-0000-4000-8000-000000000001',
  approved_at: '2026-12-29T05:10:00+00:00',
  suspension_reason: null,
  created_at: '2026-12-29T05:00:00.123456+00:00',
  updated_at: '2026-12-29T05:15:30+00:00',
};

describe('supabase mappers', () => {
  it('normalizes Postgres +00:00 timestamps to strict UTC ISO strings ending in Z', () => {
    expect(toIsoTimestamp('2026-12-29T05:10:00+00:00')).toBe(
      '2026-12-29T05:10:00.000Z',
    );
    expect(toIsoTimestamp('2026-12-29T13:10:00+08:00')).toBe(
      '2026-12-29T05:10:00.000Z',
    );
    expect(() => toIsoTimestamp('not-a-timestamp')).toThrow();
  });

  it('maps profiles row into @paw/shared Profile and passes Zod validation', () => {
    const mapped = mapProfileRowToProfile(SAMPLE_PROFILE_ROW);
    const parsed = profileSchema.parse(mapped);

    expect(parsed.fullName).toBe('Grace Santos');
    expect(parsed.preferredTheme).toBe('light');
    expect(parsed.approvedAt).toBe('2026-12-29T05:10:00.000Z');
    expect(parsed.createdAt).toBe('2026-12-29T05:00:00.123Z');
    expect(parsed.updatedAt).toBe('2026-12-29T05:15:30.000Z');

    const meParsed = meDataSchema.parse({
      profile: parsed,
      ledTeamIds: ['10000000-0000-4000-8000-000000000001'],
      ledTeamSlugs: ['music'],
      positions: [],
      mode: 'supabase',
    });
    expect(meParsed.mode).toBe('supabase');
  });

  it('defaults unexpected preferred_theme values to dark', () => {
    const mapped = mapProfileRowToProfile({
      ...SAMPLE_PROFILE_ROW,
      preferred_theme: 'system',
    });
    expect(mapped.preferredTheme).toBe('dark');
  });
});
