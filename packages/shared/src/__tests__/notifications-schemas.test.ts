import { describe, expect, it } from 'vitest';
import {
  markReadRequestSchema,
  offlineUpcomingQuerySchema,
  pushSubscribeRequestSchema,
  sendServiceNotifyRequestSchema,
} from '../index';

describe('@paw/shared notifications & offline schemas', () => {
  it('validates mark-read payloads', () => {
    expect(markReadRequestSchema.safeParse({}).success).toBe(false);
    expect(markReadRequestSchema.safeParse({ all: true }).success).toBe(true);
    expect(
      markReadRequestSchema.safeParse({
        ids: ['91000000-0000-4000-8000-000000000001'],
      }).success,
    ).toBe(true);
  });

  it('validates push subscribe and service notify payloads', () => {
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://push.example.com/sub/1',
        keys: { p256dh: 'short', auth: 'short' },
      }).success,
    ).toBe(false);

    expect(
      sendServiceNotifyRequestSchema.parse({}),
    ).toEqual({
      channels: ['in_app', 'push', 'email'],
    });
  });

  it('validates offline sync days window bounds', () => {
    expect(offlineUpcomingQuerySchema.parse({}).days).toBe(14);
    expect(offlineUpcomingQuerySchema.safeParse({ days: 0 }).success).toBe(false);
    expect(offlineUpcomingQuerySchema.safeParse({ days: 31 }).success).toBe(false);
  });
});
