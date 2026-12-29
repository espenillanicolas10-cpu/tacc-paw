import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildServiceReminderEmailHtml,
  dispatchExternalChannels,
  escapeHtml,
} from './dispatch';

describe('notification dispatch HTML escaping (C3)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('escapes HTML special characters', () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'y'`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;',
    );
  });

  it('escapes all interpolated fields in service reminder emails', () => {
    const html = buildServiceReminderEmailHtml({
      serviceTitle: 'Sunday <img src=x onerror=alert(1)>',
      serviceDate: '2027-01-03',
      startTime: '09:00',
      location: 'Sanctuary & Lobby',
      message: '<script>evil()</script> Please arrive "early".',
    });

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('Sanctuary &amp; Lobby');
    expect(html).toContain('&lt;script&gt;evil()&lt;/script&gt;');
    expect(html).toContain('&quot;early&quot;');
  });

  it('reports emailQueued=0 on Resend non-2xx/failure and pushQueued=0 outside Demo Mode (M3)', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'false');
    vi.stubEnv('RESEND_API_KEY', 're_test_key');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('error', { status: 500 }),
    );

    const result = await dispatchExternalChannels({
      channels: ['email', 'push'],
      recipients: [
        {
          id: 'u1',
          email: 'a@tacc.local',
          fullName: 'Alice',
          emailAlerts: true,
          pushAlerts: true,
        },
      ],
      pushSubscriptions: [
        { profileId: 'u1', endpoint: 'https://fcm.googleapis.com/fcm/send/1' },
      ],
      title: 'Test',
      body: 'Body',
      linkUrl: '/services/1',
      emailHtml: '<p>Test</p>',
    });

    expect(result.demoSimulated).toBe(false);
    expect(result.emailQueued).toBe(0);
    expect(result.pushQueued).toBe(0);
  });

  it('dispatches Resend emails via /emails/batch with isolated single-recipient to arrays (H11)', async () => {
    vi.stubEnv('NEXT_PUBLIC_DEMO_MODE', 'false');
    vi.stubEnv('RESEND_API_KEY', 're_test_key');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ data: [] }), { status: 200 }));

    const result = await dispatchExternalChannels({
      channels: ['email'],
      recipients: [
        {
          id: 'u1',
          email: 'alice@tacc.local',
          fullName: 'Alice',
          emailAlerts: true,
          pushAlerts: false,
        },
        {
          id: 'u2',
          email: 'bob@tacc.local',
          fullName: 'Bob',
          emailAlerts: true,
          pushAlerts: false,
        },
      ],
      pushSubscriptions: [],
      title: 'Sunday Reminder',
      body: 'Check lineup',
      linkUrl: '/services/1',
      emailHtml: '<p>Test</p>',
    });

    expect(result.demoSimulated).toBe(false);
    expect(result.emailQueued).toBe(2);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchSpy.mock.calls[0]!;
    expect(calledUrl).toBe('https://api.resend.com/emails/batch');
    const payload = JSON.parse(String(calledInit?.body)) as Array<{
      to: string[];
    }>;
    expect(payload).toHaveLength(2);
    expect(payload[0]?.to).toEqual(['alice@tacc.local']);
    expect(payload[1]?.to).toEqual(['bob@tacc.local']);
  });
});
