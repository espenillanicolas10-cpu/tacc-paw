import { beforeEach, describe, expect, it } from 'vitest';
import { apiErrorResponseSchema, memberDetailResponseSchema } from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { PATCH } from './route';

const MEMBER_CALEB = '20000000-0000-4000-8000-000000000005';
const TEAM_MUSIC = '10000000-0000-4000-8000-000000000001';
const TEAM_PROD = '10000000-0000-4000-8000-000000000002';
const POS_KEYS = '11000000-0000-4000-8000-000000000001';
const POS_ACOUSTIC = '11000000-0000-4000-8000-000000000003';
const POS_LIGHTS = '12000000-0000-4000-8000-000000000002';
const POS_GREETER = '13000000-0000-4000-8000-000000000002';

describe('PATCH /api/v1/members/[id]/positions integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('allows Music Lead to update Music positions while preserving Ushering positions', async () => {
    const res = await PATCH(
      new Request(`http://localhost/api/v1/members/${MEMBER_CALEB}/positions`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
          'x-request-id': 'req_mpos_01',
        },
        body: JSON.stringify({
          teamId: TEAM_MUSIC,
          positionIds: [POS_KEYS, POS_ACOUSTIC],
        }),
      }),
      { params: Promise.resolve({ id: MEMBER_CALEB }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('req_mpos_01');
    const parsed = memberDetailResponseSchema.parse(await res.json());
    const ids = parsed.data.positions.map((p) => p.positionId);
    expect(ids).toContain(POS_KEYS);
    expect(ids).toContain(POS_ACOUSTIC);
    expect(ids).toContain(POS_GREETER); // Preserved from Ushering team!
  });

  it('blocks Music Lead from editing Production positions with 403 FORBIDDEN_TEAM_SCOPE', async () => {
    const res = await PATCH(
      new Request(`http://localhost/api/v1/members/${MEMBER_CALEB}/positions`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          teamId: TEAM_PROD,
          positionIds: [POS_LIGHTS],
        }),
      }),
      { params: Promise.resolve({ id: MEMBER_CALEB }) },
    );

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );
  });

  it('blocks regular members with 403 FORBIDDEN_ROLE', async () => {
    const res = await PATCH(
      new Request(`http://localhost/api/v1/members/${MEMBER_CALEB}/positions`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({ positionIds: [POS_KEYS] }),
      }),
      { params: Promise.resolve({ id: MEMBER_CALEB }) },
    );

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );
  });

  it('rejects assigning an archived position and cross-team primaryPositionId override', async () => {
    const { archiveDemoPosition } = await import('@/lib/demo/store');
    archiveDemoPosition(POS_KEYS);

    const archivedRes = await PATCH(
      new Request(`http://localhost/api/v1/members/${MEMBER_CALEB}/positions`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({ positionIds: [POS_KEYS] }),
      }),
      { params: Promise.resolve({ id: MEMBER_CALEB }) },
    );
    expect(archivedRes.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await archivedRes.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );

    // Ushering Lead cannot replace Caleb's primary position (Acoustic Guitar, Music team)
    const primaryOverride = await PATCH(
      new Request(`http://localhost/api/v1/members/${MEMBER_CALEB}/positions`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'ushering_lead',
        },
        body: JSON.stringify({
          teamId: '10000000-0000-4000-8000-000000000003',
          positionIds: [POS_GREETER],
          primaryPositionId: POS_GREETER,
        }),
      }),
      { params: Promise.resolve({ id: MEMBER_CALEB }) },
    );
    expect(primaryOverride.status).toBe(403);
    expect(
      apiErrorResponseSchema.parse(await primaryOverride.json()).error.code,
    ).toBe('FORBIDDEN_TEAM_SCOPE');
  });

  it('blocks team leads from reading or modifying pending_approval accounts (H5)', async () => {
    const PENDING_USER = '20000000-0000-4000-8000-000000000006';
    const res = await PATCH(
      new Request(`http://localhost/api/v1/members/${PENDING_USER}/positions`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          teamId: TEAM_MUSIC,
          positionIds: [],
        }),
      }),
      { params: Promise.resolve({ id: PENDING_USER }) },
    );

    expect(res.status).toBe(404);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'NOT_FOUND',
    );
  });
});
