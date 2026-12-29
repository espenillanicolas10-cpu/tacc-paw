import { describe, expect, it } from 'vitest';
import { timeStringSchema } from '@paw/shared';
import { normalizeClockTime } from './scheduling';

describe('supabase scheduling helpers', () => {
  it('normalizes Postgres time strings cleanly and preserves non-zero seconds', () => {
    expect(normalizeClockTime('09:00:00')).toBe('09:00');
    expect(normalizeClockTime('19:30:00')).toBe('19:30');
    expect(normalizeClockTime('19:30:15')).toBe('19:30:15');
    expect(normalizeClockTime('09:00')).toBe('09:00');
    expect(normalizeClockTime(null)).toBeNull();

    expect(timeStringSchema.parse(normalizeClockTime('09:00:00'))).toBe('09:00');
    expect(timeStringSchema.parse(normalizeClockTime('19:30:15'))).toBe(
      '19:30:15',
    );
  });
});
