import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  blockoutResponseSchema,
  blockoutsListResponseSchema,
  deleteResourceResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { DELETE } from './[id]/route';
import { GET, POST } from './route';

const ELENA_BLOCKOUT_ID = '80000000-0000-4000-8000-000000000001';
const ELENA_ID = '20000000-0000-4000-8000-000000000007';

describe('/api/v1/blockouts integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('allows member to create, list own, and delete own blockout', async () => {
    const createRes = await POST(
      new Request('http://localhost/api/v1/blockouts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
          'x-request-id': 'req_blk_01',
        },
        body: JSON.stringify({
          startDate: '2027-01-24',
          endDate: '2027-01-25',
          reason: 'Out of town seminar',
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    expect(createRes.headers.get('x-request-id')).toBe('req_blk_01');
    const created = blockoutResponseSchema.parse(await createRes.json());

    const listRes = await GET(
      new Request('http://localhost/api/v1/blockouts', {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
    );
    const listBody = blockoutsListResponseSchema.parse(await listRes.json());
    expect(listBody.data.every((b) => b.profileId === created.data.profileId)).toBe(true);

    const delRes = await DELETE(
      new Request(`http://localhost/api/v1/blockouts/${created.data.id}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'member' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(delRes.status).toBe(200);
    deleteResourceResponseSchema.parse(await delRes.json());
  });

  it('forbids member from viewing or deleting another member blockout', async () => {
    const viewRes = await GET(
      new Request(`http://localhost/api/v1/blockouts?profileId=${ELENA_ID}`, {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
    );
    expect(viewRes.status).toBe(403);

    const delRes = await DELETE(
      new Request(`http://localhost/api/v1/blockouts/${ELENA_BLOCKOUT_ID}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'member' },
      }),
      { params: Promise.resolve({ id: ELENA_BLOCKOUT_ID }) },
    );
    expect(delRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await delRes.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );
  });

  it('allows Lead to view all blockouts and rejects endDate < startDate', async () => {
    const leadRes = await GET(
      new Request('http://localhost/api/v1/blockouts', {
        headers: { 'x-paw-demo-persona': 'music_lead' },
      }),
    );
    expect(leadRes.status).toBe(200);
    const leadBody = blockoutsListResponseSchema.parse(await leadRes.json());
    expect(leadBody.data.length).toBeGreaterThanOrEqual(2);

    const badRes = await POST(
      new Request('http://localhost/api/v1/blockouts', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'member',
        },
        body: JSON.stringify({
          startDate: '2027-02-10',
          endDate: '2027-02-05',
        }),
      }),
    );
    expect(badRes.status).toBe(400);
  });
});
