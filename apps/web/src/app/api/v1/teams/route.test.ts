import { beforeEach, describe, expect, it } from 'vitest';
import { apiErrorResponseSchema, teamsListResponseSchema } from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET } from './route';

describe('GET /api/v1/teams integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('returns 3 teams and 17 default active positions for active members', async () => {
    const response = await GET(
      new Request('http://localhost/api/v1/teams', {
        headers: {
          'x-paw-demo-persona': 'member',
          'x-request-id': 'req_teams_01',
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('x-request-id')).toBe('req_teams_01');

    const parsed = teamsListResponseSchema.parse(await response.json());
    expect(parsed.data).toHaveLength(3);
    const totalPositions = parsed.data.reduce(
      (sum, team) => sum + team.positions.length,
      0,
    );
    expect(totalPositions).toBe(17);
    expect(parsed.meta.requestId).toBe('req_teams_01');
  });

  it('blocks pending_approval users with 403 ACCOUNT_PENDING_APPROVAL', async () => {
    const response = await GET(
      new Request('http://localhost/api/v1/teams', {
        headers: { 'x-paw-demo-persona': 'pending' },
      }),
    );

    expect(response.status).toBe(403);
    const parsed = apiErrorResponseSchema.parse(await response.json());
    expect(parsed.error.code).toBe('ACCOUNT_PENDING_APPROVAL');
  });

  it('blocks unauthenticated requests with 401 UNAUTHENTICATED', async () => {
    const response = await GET(
      new Request('http://localhost/api/v1/teams', {
        headers: { 'x-paw-demo-persona': 'anonymous' },
      }),
    );

    expect(response.status).toBe(401);
    const parsed = apiErrorResponseSchema.parse(await response.json());
    expect(parsed.error.code).toBe('UNAUTHENTICATED');
  });
});
