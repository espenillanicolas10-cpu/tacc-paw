import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  archivePositionResponseSchema,
  positionResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { DELETE, PATCH } from './[id]/route';
import { POST } from './route';

const TEAM_MUSIC = '10000000-0000-4000-8000-000000000001';

describe('Positions CRUD integration (/api/v1/positions)', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('allows Admin to create, update, and archive a position', async () => {
    const createRes = await POST(
      new Request('http://localhost/api/v1/positions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
          'x-request-id': 'req_pos_create',
        },
        body: JSON.stringify({
          teamId: TEAM_MUSIC,
          category: 'Musician',
          name: 'Violin',
        }),
      }),
    );

    expect(createRes.status).toBe(201);
    expect(createRes.headers.get('x-request-id')).toBe('req_pos_create');
    const created = positionResponseSchema.parse(await createRes.json());
    expect(created.data.name).toBe('Violin');

    const patchRes = await PATCH(
      new Request(`http://localhost/api/v1/positions/${created.data.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({ name: 'Violin & Strings' }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );

    expect(patchRes.status).toBe(200);
    const updated = positionResponseSchema.parse(await patchRes.json());
    expect(updated.data.name).toBe('Violin & Strings');

    const delRes = await DELETE(
      new Request(`http://localhost/api/v1/positions/${created.data.id}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );

    expect(delRes.status).toBe(200);
    const archived = archivePositionResponseSchema.parse(await delRes.json());
    expect(archived.data.isActive).toBe(false);
  });

  it('rejects duplicate position names with 409 CONFLICT_DUPLICATE', async () => {
    const res = await POST(
      new Request('http://localhost/api/v1/positions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          teamId: TEAM_MUSIC,
          category: 'Musician',
          name: 'keys',
        }),
      }),
    );

    expect(res.status).toBe(409);
    const parsed = apiErrorResponseSchema.parse(await res.json());
    expect(parsed.error.code).toBe('CONFLICT_DUPLICATE');
  });

  it('forbids Team Leads and Members with 403 FORBIDDEN_ROLE', async () => {
    const res = await POST(
      new Request('http://localhost/api/v1/positions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          teamId: TEAM_MUSIC,
          category: 'Musician',
          name: 'Cello',
        }),
      }),
    );

    expect(res.status).toBe(403);
    const parsed = apiErrorResponseSchema.parse(await res.json());
    expect(parsed.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('returns 404 NOT_FOUND for unknown position ID', async () => {
    const res = await DELETE(
      new Request('http://localhost/api/v1/positions/99999999-9999-4999-8999-999999999999', {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ id: '99999999-9999-4999-8999-999999999999' }) },
    );

    expect(res.status).toBe(404);
    const parsed = apiErrorResponseSchema.parse(await res.json());
    expect(parsed.error.code).toBe('NOT_FOUND');
  });
});
