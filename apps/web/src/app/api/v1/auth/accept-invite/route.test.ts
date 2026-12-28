import { beforeEach, describe, expect, it } from 'vitest';
import {
  acceptInviteResponseSchema,
  apiErrorResponseSchema,
  invitePreviewResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET, POST } from './route';

describe('/api/v1/auth/accept-invite integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('previews an active invite and allows a pending user to redeem it once', async () => {
    const previewRes = await GET(
      new Request(
        'http://localhost/api/v1/auth/accept-invite?token=paw_demo_welcome_2026',
        { headers: { 'x-request-id': 'req_inv_prev' } },
      ),
    );
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers.get('x-request-id')).toBe('req_inv_prev');
    const preview = invitePreviewResponseSchema.parse(await previewRes.json());
    expect(preview.data.status).toBe('active');

    const acceptRes = await POST(
      new Request('http://localhost/api/v1/auth/accept-invite', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'pending',
        },
        body: JSON.stringify({ token: 'paw_demo_welcome_2026' }),
      }),
    );
    expect(acceptRes.status).toBe(200);
    const accepted = acceptInviteResponseSchema.parse(await acceptRes.json());
    expect(accepted.data.profile.status).toBe('active');

    const reuseRes = await POST(
      new Request('http://localhost/api/v1/auth/accept-invite', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'pending',
        },
        body: JSON.stringify({ token: 'paw_demo_welcome_2026' }),
      }),
    );
    expect(reuseRes.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await reuseRes.json()).error.code).toBe(
      'INVALID_STATE_TRANSITION',
    );
  });

  it('returns 404 for unknown invite tokens and 401 when unauthenticated', async () => {
    const notFoundRes = await GET(
      new Request(
        'http://localhost/api/v1/auth/accept-invite?token=unknown_token_123',
      ),
    );
    expect(notFoundRes.status).toBe(404);

    const unauthRes = await POST(
      new Request('http://localhost/api/v1/auth/accept-invite', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'anonymous',
        },
        body: JSON.stringify({ token: 'paw_demo_welcome_2026' }),
      }),
    );
    expect(unauthRes.status).toBe(401);
  });

  it('rate limits unauthenticated invite previews with 429', async () => {
    for (let i = 0; i < 20; i += 1) {
      const ok = await GET(
        new Request(
          'http://localhost/api/v1/auth/accept-invite?token=paw_demo_welcome_2026',
          { headers: { 'x-forwarded-for': '203.0.113.10' } },
        ),
      );
      expect(ok.status).toBe(200);
    }

    const limited = await GET(
      new Request(
        'http://localhost/api/v1/auth/accept-invite?token=paw_demo_welcome_2026',
        { headers: { 'x-forwarded-for': '203.0.113.10' } },
      ),
    );
    expect(limited.status).toBe(429);
    expect(apiErrorResponseSchema.parse(await limited.json()).error.code).toBe(
      'RATE_LIMITED',
    );
  });
});
