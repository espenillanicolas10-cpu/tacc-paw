import { beforeEach, describe, expect, it } from 'vitest';
import { apiErrorResponseSchema, membersListResponseSchema } from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET } from './route';

describe('GET /api/v1/members integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('allows Admin to view all members including pending_approval queue', async () => {
    const res = await GET(
      new Request('http://localhost/api/v1/members?status=pending_approval', {
        headers: {
          'x-paw-demo-persona': 'admin',
          'x-request-id': 'req_members_pending',
        },
      }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('req_members_pending');
    const parsed = membersListResponseSchema.parse(await res.json());
    expect(parsed.data.total).toBe(2);
    expect(parsed.data.items.every((m) => m.profile.status === 'pending_approval')).toBe(true);
  });

  it('filters active members by search query and teamId', async () => {
    const res = await GET(
      new Request('http://localhost/api/v1/members?q=Hannah', {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
    );

    expect(res.status).toBe(200);
    const parsed = membersListResponseSchema.parse(await res.json());
    expect(parsed.data.items).toHaveLength(1);
    expect(parsed.data.items[0]?.profile.fullName).toBe('Hannah Santos');
    expect(parsed.data.items[0]?.profile.phone).toBeNull();

    const adminRes = await GET(
      new Request('http://localhost/api/v1/members?q=Hannah', {
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
    );
    const adminParsed = membersListResponseSchema.parse(await adminRes.json());
    expect(adminParsed.data.items[0]?.profile.phone).toBe('+63 917 555 0102');
  });

  it('forbids non-admin from querying pending_approval accounts', async () => {
    const res = await GET(
      new Request('http://localhost/api/v1/members?status=pending_approval', {
        headers: { 'x-paw-demo-persona': 'music_lead' },
      }),
    );

    expect(res.status).toBe(403);
    const parsed = apiErrorResponseSchema.parse(await res.json());
    expect(parsed.error.code).toBe('FORBIDDEN_ROLE');
  });

  it('returns 400 VALIDATION_ERROR for invalid teamId UUID', async () => {
    const res = await GET(
      new Request('http://localhost/api/v1/members?teamId=bad-uuid', {
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
    );

    expect(res.status).toBe(400);
    const parsed = apiErrorResponseSchema.parse(await res.json());
    expect(parsed.error.code).toBe('VALIDATION_ERROR');
  });

  it('paginates member directory results with meta', async () => {
    const res = await GET(
      new Request('http://localhost/api/v1/members?page=1&pageSize=3', {
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
    );
    expect(res.status).toBe(200);
    const parsed = membersListResponseSchema.parse(await res.json());
    expect(parsed.data.items).toHaveLength(3);
    expect(parsed.data.total).toBe(10);
    expect(parsed.meta.page).toBe(1);
    expect(parsed.meta.pageSize).toBe(3);
  });
});
