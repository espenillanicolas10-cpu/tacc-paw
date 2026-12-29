import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  deleteResourceResponseSchema,
  serviceDetailResponseSchema,
  servicesListResponseSchema,
  serviceSummaryResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import {
  DELETE as deleteService,
  GET as getService,
  PATCH as patchService,
} from './[id]/route';
import { GET, POST } from './route';

const DRAFT_SERVICE_ID = '60000000-0000-4000-8000-000000000003';

describe('Services CRUD integration (/api/v1/services)', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('hides draft services from regular members and exposes them to leads/admin', async () => {
    const memberRes = await GET(
      new Request('http://localhost/api/v1/services', {
        headers: {
          'x-paw-demo-persona': 'member',
          'x-request-id': 'req_svc_member',
        },
      }),
    );
    expect(memberRes.status).toBe(200);
    expect(memberRes.headers.get('x-request-id')).toBe('req_svc_member');
    const memberBody = servicesListResponseSchema.parse(await memberRes.json());
    expect(memberBody.data.every((s) => s.status === 'published')).toBe(true);

    const draftRes = await getService(
      new Request(`http://localhost/api/v1/services/${DRAFT_SERVICE_ID}`, {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
      { params: Promise.resolve({ id: DRAFT_SERVICE_ID }) },
    );
    expect(draftRes.status).toBe(403);

    const adminRes = await GET(
      new Request('http://localhost/api/v1/services', {
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
    );
    const adminBody = servicesListResponseSchema.parse(await adminRes.json());
    expect(adminBody.data.length).toBeGreaterThanOrEqual(3);
  });

  it('allows Lead to create/update and Admin to delete a service', async () => {
    const createRes = await POST(
      new Request('http://localhost/api/v1/services', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          title: 'Youth Worship Night',
          serviceType: 'Special Event',
          serviceDate: '2027-01-15',
          startTime: '18:00',
          endTime: '20:00',
          status: 'draft',
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const created = serviceSummaryResponseSchema.parse(await createRes.json());

    const detailRes = await getService(
      new Request(`http://localhost/api/v1/services/${created.data.id}`, {
        headers: { 'x-paw-demo-persona': 'music_lead' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(detailRes.status).toBe(200);
    serviceDetailResponseSchema.parse(await detailRes.json());

    const patchRes = await patchService(
      new Request(`http://localhost/api/v1/services/${created.data.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ status: 'published' }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(patchRes.status).toBe(200);
    expect(serviceSummaryResponseSchema.parse(await patchRes.json()).data.status).toBe(
      'published',
    );

    const leadDel = await deleteService(
      new Request(`http://localhost/api/v1/services/${created.data.id}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'music_lead' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(leadDel.status).toBe(403);

    const adminDel = await deleteService(
      new Request(`http://localhost/api/v1/services/${created.data.id}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(adminDel.status).toBe(200);
    deleteResourceResponseSchema.parse(await adminDel.json());
  });

  it('rejects invalid endTime <= startTime with 400', async () => {
    const res = await POST(
      new Request('http://localhost/api/v1/services', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({
          title: 'Bad Time Service',
          serviceDate: '2027-01-17',
          startTime: '11:00',
          endTime: '09:00',
        }),
      }),
    );

    expect(res.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('blocks a team lead from cancelling a service with other teams assigned (403)', async () => {
    const SUNDAY_1 = '60000000-0000-4000-8000-000000000001';
    const cancelRes = await patchService(
      new Request(`http://localhost/api/v1/services/${SUNDAY_1}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ status: 'cancelled' }),
      }),
      { params: Promise.resolve({ id: SUNDAY_1 }) },
    );

    expect(cancelRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await cancelRes.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );
  });

  it('rejects non-UUID service id with 400 and seeds run-of-show when templateId is provided', async () => {
    const badRes = await getService(
      new Request('http://localhost/api/v1/services/not-a-uuid', {
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: 'not-a-uuid' }) },
    );
    expect(badRes.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await badRes.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );

    const TPL_COMMUNION = '30000000-0000-4000-8000-000000000002';
    const createRes = await POST(
      new Request('http://localhost/api/v1/services', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({
          title: 'Templated Service',
          serviceDate: '2027-01-24',
          startTime: '09:00',
          templateId: TPL_COMMUNION,
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const created = serviceSummaryResponseSchema.parse(await createRes.json());
    expect(created.data.templateId).toBe(TPL_COMMUNION);

    const { getDemoRunOfShow } = await import('@/lib/demo/run-of-show');
    const ros = getDemoRunOfShow(created.data.id, {
      id: '20000000-0000-4000-8000-000000000001',
      role: 'ministry_admin',
      status: 'active',
      ledTeamIds: [],
      ledTeamSlugs: [],
    });
    expect(ros.items).toHaveLength(2);
  });

  it('redacts other members private blockouts and decline reasons from regular members (H1)', async () => {
    const { getInternalDemoStore } = await import('@/lib/demo/store');
    const SUNDAY_1 = '60000000-0000-4000-8000-000000000001';
    const MUSIC_LEAD = '20000000-0000-4000-8000-000000000002';
    getInternalDemoStore().blockouts.push({
      id: '80000000-0000-4000-8000-000000000077',
      profileId: MUSIC_LEAD,
      startDate: '2027-01-03',
      endDate: '2027-01-03',
      reason: 'Private medical leave',
      createdAt: '2026-12-01T08:00:00.000Z',
    });

    const memberRes = await getService(
      new Request(`http://localhost/api/v1/services/${SUNDAY_1}`, {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
      { params: Promise.resolve({ id: SUNDAY_1 }) },
    );
    expect(memberRes.status).toBe(200);
    const memberDetail = serviceDetailResponseSchema.parse(
      await memberRes.json(),
    ).data;
    const leadAsnForMember = memberDetail.assignments.find(
      (a) => a.profileId === MUSIC_LEAD,
    );
    expect(leadAsnForMember?.conflicts).toEqual([]);
    expect(leadAsnForMember?.declineReason).toBeNull();

    const adminRes = await getService(
      new Request(`http://localhost/api/v1/services/${SUNDAY_1}`, {
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: SUNDAY_1 }) },
    );
    const adminDetail = serviceDetailResponseSchema.parse(
      await adminRes.json(),
    ).data;
    const leadAsnForAdmin = adminDetail.assignments.find(
      (a) => a.profileId === MUSIC_LEAD,
    );
    expect(leadAsnForAdmin?.conflicts.length).toBeGreaterThan(0);
  });

  it('blocks a team lead from reverting a multi-team published service to draft (H7)', async () => {
    const SUNDAY_1 = '60000000-0000-4000-8000-000000000001';
    const revertRes = await patchService(
      new Request(`http://localhost/api/v1/services/${SUNDAY_1}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ status: 'draft' }),
      }),
      { params: Promise.resolve({ id: SUNDAY_1 }) },
    );
    expect(revertRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await revertRes.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );
  });
});
