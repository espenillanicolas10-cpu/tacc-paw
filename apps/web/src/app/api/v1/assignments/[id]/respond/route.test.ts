import { beforeEach, describe, expect, it } from 'vitest';
import { apiErrorResponseSchema, assignmentResponseSchema } from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { POST } from './route';

const CALEB_ASSIGNMENT_ID = '70000000-0000-4000-8000-000000000002';

describe('POST /api/v1/assignments/[id]/respond integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('allows the assigned member to confirm and decline with reason', async () => {
    const confirmRes = await POST(
      new Request(
        `http://localhost/api/v1/assignments/${CALEB_ASSIGNMENT_ID}/respond`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'member',
            'x-request-id': 'req_resp_01',
          },
          body: JSON.stringify({ status: 'confirmed' }),
        },
      ),
      { params: Promise.resolve({ id: CALEB_ASSIGNMENT_ID }) },
    );

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.headers.get('x-request-id')).toBe('req_resp_01');
    const confirmed = assignmentResponseSchema.parse(await confirmRes.json());
    expect(confirmed.data.status).toBe('confirmed');

    const declineRes = await POST(
      new Request(
        `http://localhost/api/v1/assignments/${CALEB_ASSIGNMENT_ID}/respond`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'member',
          },
          body: JSON.stringify({
            status: 'declined',
            declineReason: 'Emergency family commitment',
          }),
        },
      ),
      { params: Promise.resolve({ id: CALEB_ASSIGNMENT_ID }) },
    );

    expect(declineRes.status).toBe(200);
    const declined = assignmentResponseSchema.parse(await declineRes.json());
    expect(declined.data.status).toBe('declined');
    expect(declined.data.declineReason).toBe('Emergency family commitment');
  });

  it('requires a reason when declining (400)', async () => {
    const res = await POST(
      new Request(
        `http://localhost/api/v1/assignments/${CALEB_ASSIGNMENT_ID}/respond`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'member',
          },
          body: JSON.stringify({ status: 'declined' }),
        },
      ),
      { params: Promise.resolve({ id: CALEB_ASSIGNMENT_ID }) },
    );

    expect(res.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('blocks other users (including Admin) from responding on behalf of someone else', async () => {
    const res = await POST(
      new Request(
        `http://localhost/api/v1/assignments/${CALEB_ASSIGNMENT_ID}/respond`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'admin',
          },
          body: JSON.stringify({ status: 'confirmed' }),
        },
      ),
      { params: Promise.resolve({ id: CALEB_ASSIGNMENT_ID }) },
    );

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );
  });

  it('rejects responding while a swap request is open (409)', async () => {
    const SWAP_OPEN_ASSIGNMENT = '70000000-0000-4000-8000-000000000006';
    const res = await POST(
      new Request(
        `http://localhost/api/v1/assignments/${SWAP_OPEN_ASSIGNMENT}/respond`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'production_lead',
          },
          body: JSON.stringify({ status: 'confirmed' }),
        },
      ),
      { params: Promise.resolve({ id: SWAP_OPEN_ASSIGNMENT }) },
    );
    // Non-owner hits 403 first; verify via demo store helper or directly on Caleb's open swap
    expect(res.status).toBe(403);

    const { POST: createSwap } = await import('@/app/api/v1/swaps/route');
    await createSwap(
      new Request('http://localhost/api/v1/swaps', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          assignmentId: CALEB_ASSIGNMENT_ID,
          targetProfileId: '20000000-0000-4000-8000-000000000002',
        }),
      }),
    );

    const midSwapRes = await POST(
      new Request(
        `http://localhost/api/v1/assignments/${CALEB_ASSIGNMENT_ID}/respond`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'member',
          },
          body: JSON.stringify({ status: 'confirmed' }),
        },
      ),
      { params: Promise.resolve({ id: CALEB_ASSIGNMENT_ID }) },
    );
    expect(midSwapRes.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await midSwapRes.json()).error.code).toBe(
      'INVALID_STATE_TRANSITION',
    );
  });
});
