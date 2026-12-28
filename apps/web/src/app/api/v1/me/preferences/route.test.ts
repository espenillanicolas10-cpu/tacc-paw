import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  meResponseSchema,
  updatePreferencesResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET as getMe } from '../route';
import { PATCH } from './route';

describe('PATCH /api/v1/me/preferences integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('updates theme, alert flags, and phone and persists to /api/v1/me', async () => {
    const response = await PATCH(
      new Request('http://localhost/api/v1/me/preferences', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
          'x-request-id': 'req_pref_01',
        },
        body: JSON.stringify({
          preferredTheme: 'light',
          emailAlerts: false,
          phone: '+63 917 888 0000',
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('x-request-id')).toBe('req_pref_01');

    const parsed = updatePreferencesResponseSchema.parse(await response.json());
    expect(parsed.data.preferredTheme).toBe('light');
    expect(parsed.data.emailAlerts).toBe(false);
    expect(parsed.data.phone).toBe('+63 917 888 0000');

    const verifyMe = await getMe(
      new Request('http://localhost/api/v1/me', {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
    );
    const meBody = meResponseSchema.parse(await verifyMe.json());
    expect(meBody.data.profile.preferredTheme).toBe('light');
  });

  it('blocks pending_approval users with 403 ACCOUNT_PENDING_APPROVAL', async () => {
    const response = await PATCH(
      new Request('http://localhost/api/v1/me/preferences', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'pending',
        },
        body: JSON.stringify({ preferredTheme: 'light' }),
      }),
    );

    expect(response.status).toBe(403);
    const parsed = apiErrorResponseSchema.parse(await response.json());
    expect(parsed.error.code).toBe('ACCOUNT_PENDING_APPROVAL');
    expect(parsed.error.requestId).toBe(response.headers.get('x-request-id'));
  });

  it('blocks unauthenticated requests with 401 UNAUTHENTICATED', async () => {
    const response = await PATCH(
      new Request('http://localhost/api/v1/me/preferences', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'anonymous',
        },
        body: JSON.stringify({ preferredTheme: 'light' }),
      }),
    );

    expect(response.status).toBe(401);
    const parsed = apiErrorResponseSchema.parse(await response.json());
    expect(parsed.error.code).toBe('UNAUTHENTICATED');
  });

  it('returns 400 VALIDATION_ERROR for empty or invalid payloads', async () => {
    const emptyRes = await PATCH(
      new Request('http://localhost/api/v1/me/preferences', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      }),
    );

    expect(emptyRes.status).toBe(400);
    const parsed = apiErrorResponseSchema.parse(await emptyRes.json());
    expect(parsed.error.code).toBe('VALIDATION_ERROR');
    expect(parsed.error.details?.length).toBeGreaterThanOrEqual(1);
  });
});
