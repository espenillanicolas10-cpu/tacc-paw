import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  deleteInviteResponseSchema,
  inviteResponseSchema,
  invitesListResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { DELETE } from './[id]/route';
import { GET, POST } from './route';

const USED_INVITE_ID = '50000000-0000-4000-8000-000000000002';

describe('Invites CRUD integration (/api/v1/invites)', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('allows Admin to list, create, and revoke an invite', async () => {
    const listRes = await GET(
      new Request('http://localhost/api/v1/invites', {
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
    );
    expect(listRes.status).toBe(200);
    const listBody = invitesListResponseSchema.parse(await listRes.json());
    expect(listBody.data.length).toBeGreaterThanOrEqual(2);

    const createRes = await POST(
      new Request('http://localhost/api/v1/invites', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
          'x-request-id': 'req_inv_create',
        },
        body: JSON.stringify({
          assignedRole: 'member',
          expiresInDays: 10,
          notes: 'Worship Night volunteers',
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    expect(createRes.headers.get('x-request-id')).toBe('req_inv_create');
    const created = inviteResponseSchema.parse(await createRes.json());
    expect(created.data.status).toBe('active');

    const delRes = await DELETE(
      new Request(`http://localhost/api/v1/invites/${created.data.id}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(delRes.status).toBe(200);
    deleteInviteResponseSchema.parse(await delRes.json());
  });

  it('blocks deleting an already redeemed invite with 409', async () => {
    const res = await DELETE(
      new Request(`http://localhost/api/v1/invites/${USED_INVITE_ID}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: USED_INVITE_ID }) },
    );

    expect(res.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'INVALID_STATE_TRANSITION',
    );
  });

  it('forbids Team Leads from managing invites with 403', async () => {
    const res = await GET(
      new Request('http://localhost/api/v1/invites', {
        headers: { 'x-paw-demo-persona': 'ushering_lead' },
      }),
    );

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );
  });
});
