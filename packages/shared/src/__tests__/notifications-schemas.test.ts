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

    // SSRF & non-HTTPS endpoint rejection
    const validKeys = {
      p256dh: 'p256dh_valid_key_1234',
      auth: 'auth_valid_key_1234',
    };
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'http://fcm.googleapis.com/fcm/send/abc',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://localhost/push',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://169.254.169.254/latest/meta-data',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://127.0.0.1:8080/push',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://[::1]/push',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://[fc00::1]/push',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://[::ffff:127.0.0.1]/push',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://[::ffff:169.254.169.254]/latest',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://[fe81::1]/push',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://sub.localhost/push',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://100.100.100.200/latest',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://224.0.0.1/push',
        keys: validKeys,
      }).success,
    ).toBe(false);
    expect(
      pushSubscribeRequestSchema.safeParse({
        endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
        keys: validKeys,
      }).success,
    ).toBe(true);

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
