import { beforeEach, describe, expect, it } from 'vitest';
import { apiErrorResponseSchema, meResponseSchema } from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET } from './route';

describe('GET /api/v1/me integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('defaults to Ministry Admin in demo mode and honors x-request-id', async () => {
    const response = await GET(
      new Request('http://localhost/api/v1/me', {
        headers: { 'x-request-id': 'req_me_admin' },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('x-request-id')).toBe('req_me_admin');

    const parsed = meResponseSchema.parse(await response.json());
    expect(parsed.data.profile.role).toBe('ministry_admin');
    expect(parsed.data.demoPersona).toBe('admin');
    expect(parsed.meta.requestId).toBe('req_me_admin');
  });

  it('switches persona via x-paw-demo-persona header and cookie', async () => {
    const headerRes = await GET(
      new Request('http://localhost/api/v1/me', {
        headers: { 'x-paw-demo-persona': 'music_lead' },
      }),
    );
    expect(headerRes.status).toBe(200);
    const headerBody = meResponseSchema.parse(await headerRes.json());
    expect(headerBody.data.profile.role).toBe('team_lead');
    expect(headerBody.data.ledTeamSlugs).toEqual(['music']);

    const cookieRes = await GET(
      new Request('http://localhost/api/v1/me', {
        headers: { cookie: 'paw_demo_persona=member' },
      }),
    );
    expect(cookieRes.status).toBe(200);
    const cookieBody = meResponseSchema.parse(await cookieRes.json());
    expect(cookieBody.data.profile.role).toBe('member');
    expect(cookieBody.data.positions.length).toBeGreaterThanOrEqual(2);
  });

  it('allows pending_approval users to read /me so UI can route to /pending', async () => {
    const response = await GET(
      new Request('http://localhost/api/v1/me', {
        headers: { 'x-paw-demo-persona': 'pending' },
      }),
    );

    expect(response.status).toBe(200);
    const parsed = meResponseSchema.parse(await response.json());
    expect(parsed.data.profile.status).toBe('pending_approval');
  });

  it('returns 401 UNAUTHENTICATED for anonymous persona', async () => {
    const response = await GET(
      new Request('http://localhost/api/v1/me', {
        headers: { 'x-paw-demo-persona': 'anonymous' },
      }),
    );

    expect(response.status).toBe(401);
    const parsed = apiErrorResponseSchema.parse(await response.json());
    expect(parsed.error.code).toBe('UNAUTHENTICATED');
    expect(parsed.error.requestId).toBe(response.headers.get('x-request-id'));
  });

  it('returns 400 VALIDATION_ERROR for invalid persona header', async () => {
    const response = await GET(
      new Request('http://localhost/api/v1/me', {
        headers: { 'x-paw-demo-persona': 'invalid_role' },
      }),
    );

    expect(response.status).toBe(400);
    const parsed = apiErrorResponseSchema.parse(await response.json());
    expect(parsed.error.code).toBe('VALIDATION_ERROR');
  });

  it('fails closed in production when NEXT_PUBLIC_DEMO_MODE is unset or persona header is omitted', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      delete process.env.NEXT_PUBLIC_DEMO_MODE;

      const unsetRes = await GET(new Request('http://localhost/api/v1/me'));
      expect(unsetRes.status).toBe(401);
      expect(apiErrorResponseSchema.parse(await unsetRes.json()).error.code).toBe(
        'UNAUTHENTICATED',
      );

      process.env.NEXT_PUBLIC_DEMO_MODE = 'true';
      const noPersonaRes = await GET(new Request('http://localhost/api/v1/me'));
      expect(noPersonaRes.status).toBe(401);
      expect(
        apiErrorResponseSchema.parse(await noPersonaRes.json()).error.code,
      ).toBe('UNAUTHENTICATED');

      const explicitRes = await GET(
        new Request('http://localhost/api/v1/me', {
          headers: { 'x-paw-demo-persona': 'member' },
        }),
      );
      expect(explicitRes.status).toBe(200);
      expect(meResponseSchema.parse(await explicitRes.json()).data.profile.role).toBe(
        'member',
      );
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevDemoMode === undefined) {
        delete process.env.NEXT_PUBLIC_DEMO_MODE;
      } else {
        process.env.NEXT_PUBLIC_DEMO_MODE = prevDemoMode;
      }
    }
  });

  it('handles malformed percent-encoded demo persona cookie as 400 instead of 500 (M3)', async () => {
    const response = await GET(
      new Request('http://localhost/api/v1/me', {
        headers: { cookie: 'paw_demo_persona=%E0%A4%A' },
      }),
    );

    expect(response.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await response.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('denies suspended accounts on GET /api/v1/me with 403 ACCOUNT_SUSPENDED (H4)', async () => {
    const { getInternalDemoStore } = await import('@/lib/demo/store');
    const member = getInternalDemoStore().members.find(
      (m) => m.profile.id === '20000000-0000-4000-8000-000000000005',
    );
    expect(member).toBeDefined();
    member!.profile.status = 'suspended';

    const response = await GET(
      new Request('http://localhost/api/v1/me', {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
    );

    expect(response.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await response.json()).error.code).toBe(
      'ACCOUNT_SUSPENDED',
    );
  });
});
