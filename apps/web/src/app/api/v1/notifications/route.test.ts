import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  markReadResponseSchema,
  notificationsListResponseSchema,
  pushSubscriptionStatusResponseSchema,
  sendServiceNotifyResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import {
  DELETE as pushUnsubscribe,
  POST as pushSubscribe,
} from '../push/subscribe/route';
import { POST as sendNotify } from '../services/[id]/notify/route';
import { POST as markRead } from './mark-read/route';
import { GET } from './route';

const SVC_SUNDAY_1 = '60000000-0000-4000-8000-000000000001';
const TEAM_MUSIC = '10000000-0000-4000-8000-000000000001';
const TEAM_PROD = '10000000-0000-4000-8000-000000000002';

describe('Notifications, Push & Notify API integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('lists own notifications and marks all read', async () => {
    const listRes = await GET(
      new Request('http://localhost/api/v1/notifications', {
        headers: {
          'x-paw-demo-persona': 'member',
          'x-request-id': 'req_notif_list',
        },
      }),
    );
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get('x-request-id')).toBe('req_notif_list');
    const listBody = notificationsListResponseSchema.parse(await listRes.json());
    expect(listBody.data.unreadCount).toBe(1);
    expect(listBody.meta.page).toBe(1);
    expect(listBody.meta.pageSize).toBe(50);
    expect(listBody.meta.total).toBe(1);

    const markRes = await markRead(
      new Request('http://localhost/api/v1/notifications/mark-read', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({ all: true }),
      }),
    );
    expect(markRes.status).toBe(200);
    const marked = markReadResponseSchema.parse(await markRes.json());
    expect(marked.data.updatedCount).toBe(1);
    expect(marked.data.unreadCount).toBe(0);
  });

  it('handles Web Push subscribe and unsubscribe', async () => {
    const subRes = await pushSubscribe(
      new Request('http://localhost/api/v1/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          endpoint: 'https://push.example.com/device/123',
          keys: { p256dh: 'p256dh_sample_key_1234', auth: 'auth_key_1234' },
        }),
      }),
    );
    expect(subRes.status).toBe(201);
    expect(
      pushSubscriptionStatusResponseSchema.parse(await subRes.json()).data
        .subscribed,
    ).toBe(true);

    const unsubRes = await pushUnsubscribe(
      new Request('http://localhost/api/v1/push/subscribe', {
        method: 'DELETE',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          endpoint: 'https://push.example.com/device/123',
        }),
      }),
    );
    expect(unsubRes.status).toBe(200);
    expect(
      pushSubscriptionStatusResponseSchema.parse(await unsubRes.json()).data
        .subscribed,
    ).toBe(false);
  });

  it('enforces team-scoped RBAC on POST /services/[id]/notify and creates in-app alerts', async () => {
    const memberRes = await sendNotify(
      new Request(`http://localhost/api/v1/services/${SVC_SUNDAY_1}/notify`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({ channels: ['in_app'] }),
      }),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );
    expect(memberRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await memberRes.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );

    const wrongTeamRes = await sendNotify(
      new Request(`http://localhost/api/v1/services/${SVC_SUNDAY_1}/notify`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ teamIds: [TEAM_PROD], channels: ['in_app'] }),
      }),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );
    expect(wrongTeamRes.status).toBe(403);
    expect(
      apiErrorResponseSchema.parse(await wrongTeamRes.json()).error.code,
    ).toBe('FORBIDDEN_TEAM_SCOPE');

    const musicOkRes = await sendNotify(
      new Request(`http://localhost/api/v1/services/${SVC_SUNDAY_1}/notify`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          teamIds: [TEAM_MUSIC],
          channels: ['in_app', 'push', 'email'],
          message: 'Please arrive 30m early for soundcheck.',
        }),
      }),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );
    expect(musicOkRes.status).toBe(200);
    const sent = sendServiceNotifyResponseSchema.parse(await musicOkRes.json());
    expect(sent.data.recipientsCount).toBeGreaterThanOrEqual(2);
    expect(sent.data.deliverySummary.inAppCreated).toBe(
      sent.data.recipientsCount,
    );
    expect(sent.data.deliverySummary.demoSimulated).toBe(true);
  });

  it('rejects cross-user push subscription hijack (409) and unsafe endpoints (400)', async () => {
    const hijackEndpoint = 'https://fcm.googleapis.com/fcm/send/shared-device';
    const first = await pushSubscribe(
      new Request('http://localhost/api/v1/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          endpoint: hijackEndpoint,
          keys: { p256dh: 'p256dh_owner_key_123', auth: 'auth_owner_key_123' },
        }),
      }),
    );
    expect(first.status).toBe(201);

    const hijack = await pushSubscribe(
      new Request('http://localhost/api/v1/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          endpoint: hijackEndpoint,
          keys: { p256dh: 'p256dh_other_key_123', auth: 'auth_other_key_123' },
        }),
      }),
    );
    expect(hijack.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await hijack.json()).error.code).toBe(
      'CONFLICT_DUPLICATE',
    );

    const ssrf = await pushSubscribe(
      new Request('http://localhost/api/v1/push/subscribe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          endpoint: 'https://169.254.169.254/latest/meta-data',
          keys: { p256dh: 'p256dh_valid_key_123', auth: 'auth_valid_key_123' },
        }),
      }),
    );
    expect(ssrf.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await ssrf.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('rate limits repeated POST /services/[id]/notify bursts with 429', async () => {
    for (let i = 0; i < 10; i += 1) {
      const ok = await sendNotify(
        new Request(`http://localhost/api/v1/services/${SVC_SUNDAY_1}/notify`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'music_lead',
          },
          body: JSON.stringify({ teamIds: [TEAM_MUSIC], channels: ['in_app'] }),
        }),
        { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
      );
      expect(ok.status).toBe(200);
    }

    const limited = await sendNotify(
      new Request(`http://localhost/api/v1/services/${SVC_SUNDAY_1}/notify`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ teamIds: [TEAM_MUSIC], channels: ['in_app'] }),
      }),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );
    expect(limited.status).toBe(429);
    expect(apiErrorResponseSchema.parse(await limited.json()).error.code).toBe(
      'RATE_LIMITED',
    );
  });

  it('rejects sending reminders for draft services with 409 INVALID_STATE_TRANSITION (H10)', async () => {
    const { resetRateLimits } = await import('@/lib/api/rate-limit');
    resetRateLimits();
    const DRAFT_SERVICE_ID = '60000000-0000-4000-8000-000000000003';
    const res = await sendNotify(
      new Request(
        `http://localhost/api/v1/services/${DRAFT_SERVICE_ID}/notify`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'admin',
          },
          body: JSON.stringify({ channels: ['in_app'] }),
        },
      ),
      { params: Promise.resolve({ id: DRAFT_SERVICE_ID }) },
    );
    expect(res.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'INVALID_STATE_TRANSITION',
    );
  });
});
