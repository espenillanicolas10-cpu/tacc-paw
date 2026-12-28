import { beforeEach, describe, expect, it } from 'vitest';
import { apiErrorResponseSchema, memberDetailResponseSchema } from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { PATCH } from './route';

const ADMIN_ID = '20000000-0000-4000-8000-000000000001';
const MEMBER_CALEB = '20000000-0000-4000-8000-000000000005';
const TEAM_MUSIC = '10000000-0000-4000-8000-000000000001';

describe('PATCH /api/v1/members/[id]/roles integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('promotes a member to multi-team/team_lead with valid ledTeamIds', async () => {
    const res = await PATCH(
      new Request(`http://localhost/api/v1/members/${MEMBER_CALEB}/roles`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
          'x-request-id': 'req_roles_01',
        },
        body: JSON.stringify({ role: 'team_lead', ledTeamIds: [TEAM_MUSIC] }),
      }),
      { params: Promise.resolve({ id: MEMBER_CALEB }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('req_roles_01');
    const parsed = memberDetailResponseSchema.parse(await res.json());
    expect(parsed.data.profile.role).toBe('team_lead');
    expect(parsed.data.ledTeamSlugs).toEqual(['music']);
  });

  it('rejects team_lead without ledTeamIds with 400 VALIDATION_ERROR', async () => {
    const res = await PATCH(
      new Request(`http://localhost/api/v1/members/${MEMBER_CALEB}/roles`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'team_lead', ledTeamIds: [] }),
      }),
      { params: Promise.resolve({ id: MEMBER_CALEB }) },
    );

    expect(res.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('blocks demoting the last active Ministry Admin with 409', async () => {
    const res = await PATCH(
      new Request(`http://localhost/api/v1/members/${ADMIN_ID}/roles`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'member' }),
      }),
      { params: Promise.resolve({ id: ADMIN_ID }) },
    );

    expect(res.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'INVALID_STATE_TRANSITION',
    );
  });

  it('forbids Team Leads from editing roles with 403', async () => {
    const res = await PATCH(
      new Request(`http://localhost/api/v1/members/${MEMBER_CALEB}/roles`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'production_lead',
        },
        body: JSON.stringify({ role: 'ministry_admin' }),
      }),
      { params: Promise.resolve({ id: MEMBER_CALEB }) },
    );

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );
  });
});
