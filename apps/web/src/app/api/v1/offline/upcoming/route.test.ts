import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  offlineSnapshotResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET } from './route';

describe('GET /api/v1/offline/upcoming integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('returns services, run-of-show, and songs bundle respecting role draft visibility', async () => {
    const memberRes = await GET(
      new Request('http://localhost/api/v1/offline/upcoming?days=14', {
        headers: {
          'x-paw-demo-persona': 'member',
          'x-request-id': 'req_offline_mem',
        },
      }),
    );
    expect(memberRes.status).toBe(200);
    expect(memberRes.headers.get('x-request-id')).toBe('req_offline_mem');
    const memberBundle = offlineSnapshotResponseSchema.parse(
      await memberRes.json(),
    );
    expect(
      memberBundle.data.services.every(
        (s) => s.service.status === 'published',
      ),
    ).toBe(true);
    expect(memberBundle.data.songs.length).toBeGreaterThanOrEqual(3);

    const adminRes = await GET(
      new Request('http://localhost/api/v1/offline/upcoming?days=14', {
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
    );
    const adminBundle = offlineSnapshotResponseSchema.parse(
      await adminRes.json(),
    );
    expect(adminBundle.data.services.length).toBeGreaterThan(
      memberBundle.data.services.length,
    );
  });

  it('rejects out-of-range days (400), pending (403), and anonymous (401)', async () => {
    const badRes = await GET(
      new Request('http://localhost/api/v1/offline/upcoming?days=99'),
    );
    expect(badRes.status).toBe(400);

    const pendingRes = await GET(
      new Request('http://localhost/api/v1/offline/upcoming', {
        headers: { 'x-paw-demo-persona': 'pending' },
      }),
    );
    expect(pendingRes.status).toBe(403);

    const unauthRes = await GET(
      new Request('http://localhost/api/v1/offline/upcoming', {
        headers: { 'x-paw-demo-persona': 'anonymous' },
      }),
    );
    expect(unauthRes.status).toBe(401);
    expect(apiErrorResponseSchema.parse(await unauthRes.json()).error.code).toBe(
      'UNAUTHENTICATED',
    );
  });
});
