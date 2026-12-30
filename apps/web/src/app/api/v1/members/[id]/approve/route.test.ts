import { beforeEach, describe, expect, it } from 'vitest';
import { apiErrorResponseSchema, memberDetailResponseSchema } from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { POST as rejectMember } from '../reject/route';
import { POST as approveMember } from './route';

const PENDING_MIA = '20000000-0000-4000-8000-000000000006';
const ADMIN_ID = '20000000-0000-4000-8000-000000000001';
const POS_KEYS = '11000000-0000-4000-8000-000000000001';

describe('POST /api/v1/members/[id]/approve & /reject integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('approves a pending user with initial positions and blocks double-approve with 409', async () => {
    const res = await approveMember(
      new Request(`http://localhost/api/v1/members/${PENDING_MIA}/approve`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
          'x-request-id': 'req_approve_01',
        },
        body: JSON.stringify({ positionIds: [POS_KEYS] }),
      }),
      { params: Promise.resolve({ id: PENDING_MIA }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('req_approve_01');
    const parsed = memberDetailResponseSchema.parse(await res.json());
    expect(parsed.data.profile.status).toBe('active');
    expect(parsed.data.profile.approvedBy).toBe(ADMIN_ID);
    expect(parsed.data.profile.approvedAt).toBeTruthy();
    expect(parsed.data.positions).toHaveLength(1);

    const dupRes = await approveMember(
      new Request(`http://localhost/api/v1/members/${PENDING_MIA}/approve`, {
        method: 'POST',
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: PENDING_MIA }) },
    );
    expect(dupRes.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await dupRes.json()).error.code).toBe(
      'INVALID_STATE_TRANSITION',
    );
  });

  it('rejects/suspends a user with audit reason, blocks double-suspend and self-suspend with 409', async () => {
    const res = await rejectMember(
      new Request(`http://localhost/api/v1/members/${PENDING_MIA}/reject`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({ reason: 'Incomplete onboarding' }),
      }),
      { params: Promise.resolve({ id: PENDING_MIA }) },
    );
    expect(res.status).toBe(200);
    const suspended = memberDetailResponseSchema.parse(await res.json());
    expect(suspended.data.profile.status).toBe('suspended');
    expect(suspended.data.profile.suspensionReason).toBe(
      'Incomplete onboarding',
    );

    const dupSuspend = await rejectMember(
      new Request(`http://localhost/api/v1/members/${PENDING_MIA}/reject`, {
        method: 'POST',
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: PENDING_MIA }) },
    );
    expect(dupSuspend.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await dupSuspend.json()).error.code).toBe(
      'INVALID_STATE_TRANSITION',
    );

    const selfRes = await rejectMember(
      new Request(`http://localhost/api/v1/members/${ADMIN_ID}/reject`, {
        method: 'POST',
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: ADMIN_ID }) },
    );
    expect(selfRes.status).toBe(409);
  });

  it('reactivates a suspended member and clears suspensionReason', async () => {
    const ACTIVE_CALEB = '20000000-0000-4000-8000-000000000005';

    const suspendRes = await rejectMember(
      new Request(`http://localhost/api/v1/members/${ACTIVE_CALEB}/reject`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({ reason: 'Temporary leave' }),
      }),
      { params: Promise.resolve({ id: ACTIVE_CALEB }) },
    );
    expect(suspendRes.status).toBe(200);
    expect(
      memberDetailResponseSchema.parse(await suspendRes.json()).data.profile
        .status,
    ).toBe('suspended');

    const reactivateRes = await approveMember(
      new Request(`http://localhost/api/v1/members/${ACTIVE_CALEB}/approve`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: ACTIVE_CALEB }) },
    );
    expect(reactivateRes.status).toBe(200);
    const parsed = memberDetailResponseSchema.parse(await reactivateRes.json());
    expect(parsed.data.profile.status).toBe('active');
    expect(parsed.data.profile.suspensionReason).toBeNull();
  });

  it('forbids Team Leads from approving or rejecting members', async () => {
    const res = await approveMember(
      new Request(`http://localhost/api/v1/members/${PENDING_MIA}/approve`, {
        method: 'POST',
        headers: { 'x-paw-demo-persona': 'music_lead' },
      }),
      { params: Promise.resolve({ id: PENDING_MIA }) },
    );

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );
  });
});
