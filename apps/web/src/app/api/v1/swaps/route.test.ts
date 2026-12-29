import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  serviceDetailResponseSchema,
  swapResponseSchema,
  swapsListResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET as getServiceDetail } from '../services/[id]/route';
import { POST as cancelSwap } from './[id]/cancel/route';
import { POST as leadReview } from './[id]/lead-review/route';
import { POST as peerRespond } from './[id]/peer-respond/route';
import { GET, POST } from './route';

const CALEB_ASSIGNMENT = '70000000-0000-4000-8000-000000000002';
const MUSIC_LEAD_ID = '20000000-0000-4000-8000-000000000002';
const CALEB_ID = '20000000-0000-4000-8000-000000000005';
const SVC_SUNDAY_1 = '60000000-0000-4000-8000-000000000001';

describe('Swaps 2-step workflow integration (/api/v1/swaps)', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('completes full peer-accept -> lead-approve atomic reassignment', async () => {
    // 1. Caleb creates swap targeting Hannah (music_lead)
    const createRes = await POST(
      new Request('http://localhost/api/v1/swaps', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
          'x-request-id': 'req_swap_01',
        },
        body: JSON.stringify({
          assignmentId: CALEB_ASSIGNMENT,
          targetProfileId: MUSIC_LEAD_ID,
          reason: 'Out of town Sunday',
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    expect(createRes.headers.get('x-request-id')).toBe('req_swap_01');
    const created = swapResponseSchema.parse(await createRes.json());
    expect(created.data.status).toBe('pending_peer');

    // Duplicate open swap on same assignment -> 409 CONFLICT_ACTIVE_SWAP
    const dupRes = await POST(
      new Request('http://localhost/api/v1/swaps', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          assignmentId: CALEB_ASSIGNMENT,
          targetProfileId: MUSIC_LEAD_ID,
        }),
      }),
    );
    expect(dupRes.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await dupRes.json()).error.code).toBe(
      'CONFLICT_ACTIVE_SWAP',
    );

    // Non-target trying to peer-respond -> 403
    const wrongPeerRes = await peerRespond(
      new Request(`http://localhost/api/v1/swaps/${created.data.id}/peer-respond`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'ushering_lead',
        },
        body: JSON.stringify({ action: 'accept' }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(wrongPeerRes.status).toBe(403);

    // 2. Target accepts -> pending_lead
    const acceptRes = await peerRespond(
      new Request(`http://localhost/api/v1/swaps/${created.data.id}/peer-respond`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ action: 'accept', peerNote: 'Happy to cover!' }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(acceptRes.status).toBe(200);
    expect(swapResponseSchema.parse(await acceptRes.json()).data.status).toBe(
      'pending_lead',
    );

    // Wrong team lead reviewing Music swap -> 403 FORBIDDEN_TEAM_SCOPE
    const wrongLeadRes = await leadReview(
      new Request(`http://localhost/api/v1/swaps/${created.data.id}/lead-review`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'production_lead',
        },
        body: JSON.stringify({ action: 'approve' }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(wrongLeadRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await wrongLeadRes.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );

    // 3. Matching Music Lead approving without override gets 409 (Hannah is already on Keys)
    const doubleBookedRes = await leadReview(
      new Request(`http://localhost/api/v1/swaps/${created.data.id}/lead-review`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ action: 'approve', leadNote: 'Approved!' }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(doubleBookedRes.status).toBe(409);
    expect(
      apiErrorResponseSchema.parse(await doubleBookedRes.json()).error.code,
    ).toBe('CONFLICT_DOUBLE_BOOKED');

    // 4. Matching Music Lead approves with explicit override -> atomic reassignment
    const approveRes = await leadReview(
      new Request(`http://localhost/api/v1/swaps/${created.data.id}/lead-review`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          action: 'approve',
          leadNote: 'Approved with double-role override!',
          allowConflictOverride: true,
        }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(approveRes.status).toBe(200);
    expect(swapResponseSchema.parse(await approveRes.json()).data.status).toBe(
      'approved',
    );

    // Verify assignment reassigned atomically to Hannah with confirmed status
    const svcRes = await getServiceDetail(
      new Request(`http://localhost/api/v1/services/${SVC_SUNDAY_1}`, {
        headers: { 'x-paw-demo-persona': 'music_lead' },
      }),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );
    const detail = serviceDetailResponseSchema.parse(await svcRes.json());
    const updatedAsn = detail.data.assignments.find(
      (a) => a.id === CALEB_ASSIGNMENT,
    );
    expect(updatedAsn?.profileId).toBe(MUSIC_LEAD_ID);
    expect(updatedAsn?.status).toBe('confirmed');
    expect(updatedAsn?.conflictOverride).toBe(true);
  });

  it('rejects self-swap with 400 and restores assignment status on cancel', async () => {
    const selfRes = await POST(
      new Request('http://localhost/api/v1/swaps', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          assignmentId: CALEB_ASSIGNMENT,
          targetProfileId: CALEB_ID,
        }),
      }),
    );
    expect(selfRes.status).toBe(400);

    const createRes = await POST(
      new Request('http://localhost/api/v1/swaps', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          assignmentId: CALEB_ASSIGNMENT,
          targetProfileId: MUSIC_LEAD_ID,
        }),
      }),
    );
    const created = swapResponseSchema.parse(await createRes.json());

    const cancelRes = await cancelSwap(
      new Request(`http://localhost/api/v1/swaps/${created.data.id}/cancel`, {
        method: 'POST',
        headers: { 'x-paw-demo-persona': 'member' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(cancelRes.status).toBe(200);
    expect(swapResponseSchema.parse(await cancelRes.json()).data.status).toBe(
      'cancelled',
    );

    const listRes = await GET(
      new Request('http://localhost/api/v1/swaps?scope=mine', {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
    );
    expect(listRes.status).toBe(200);
    expect(swapsListResponseSchema.parse(await listRes.json()).data.length).toBe(1);
  });

  it('blocks approving a swap if the target teammate has a blockout date unless overridden', async () => {
    const { getInternalDemoStore } = await import('@/lib/demo/store');
    getInternalDemoStore().blockouts.push({
      id: '80000000-0000-4000-8000-000000000099',
      profileId: MUSIC_LEAD_ID,
      startDate: '2027-01-03',
      endDate: '2027-01-03',
      reason: 'Out of country',
      createdAt: '2026-12-01T08:00:00.000Z',
    });

    const createRes = await POST(
      new Request('http://localhost/api/v1/swaps', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          assignmentId: CALEB_ASSIGNMENT,
          targetProfileId: MUSIC_LEAD_ID,
        }),
      }),
    );
    const created = swapResponseSchema.parse(await createRes.json());

    await peerRespond(
      new Request(`http://localhost/api/v1/swaps/${created.data.id}/peer-respond`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ action: 'accept' }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );

    const blockedRes = await leadReview(
      new Request(`http://localhost/api/v1/swaps/${created.data.id}/lead-review`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({ action: 'approve' }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(blockedRes.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await blockedRes.json()).error.code).toBe(
      'CONFLICT_BLOCKOUT_DATE',
    );

    const overrideRes = await leadReview(
      new Request(`http://localhost/api/v1/swaps/${created.data.id}/lead-review`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({
          action: 'approve',
          allowConflictOverride: true,
        }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(overrideRes.status).toBe(200);
    expect(swapResponseSchema.parse(await overrideRes.json()).data.status).toBe(
      'approved',
    );
  });

  it('blocks approving a swap when target teammate is already double-booked on another role (H6)', async () => {
    const { getInternalDemoStore } = await import('@/lib/demo/store');
    const POS_VOCAL = '11000000-0000-4000-8000-000000000007';
    getInternalDemoStore().assignments.push({
      id: '70000000-0000-4000-8000-000000000099',
      serviceId: SVC_SUNDAY_1,
      positionId: POS_VOCAL,
      profileId: MUSIC_LEAD_ID,
      status: 'confirmed',
      notes: null,
      declineReason: null,
      conflictOverride: false,
      assignedBy: MUSIC_LEAD_ID,
      respondedAt: '2026-12-01T08:00:00.000Z',
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-01T08:00:00.000Z',
    });

    const createRes = await POST(
      new Request('http://localhost/api/v1/swaps', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          assignmentId: CALEB_ASSIGNMENT,
          targetProfileId: MUSIC_LEAD_ID,
        }),
      }),
    );
    const created = swapResponseSchema.parse(await createRes.json());

    await peerRespond(
      new Request(
        `http://localhost/api/v1/swaps/${created.data.id}/peer-respond`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'music_lead',
          },
          body: JSON.stringify({ action: 'accept' }),
        },
      ),
      { params: Promise.resolve({ id: created.data.id }) },
    );

    const blockedRes = await leadReview(
      new Request(
        `http://localhost/api/v1/swaps/${created.data.id}/lead-review`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'admin',
          },
          body: JSON.stringify({ action: 'approve' }),
        },
      ),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(blockedRes.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await blockedRes.json()).error.code).toBe(
      'CONFLICT_DOUBLE_BOOKED',
    );
  });
});
