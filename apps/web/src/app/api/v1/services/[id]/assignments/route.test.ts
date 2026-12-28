import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  assignmentResponseSchema,
  deleteResourceResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { DELETE as deleteAssignment } from '../../../assignments/[id]/route';
import { POST } from './route';

const SVC_SUNDAY_1 = '60000000-0000-4000-8000-000000000001';
const SVC_MIDWEEK = '60000000-0000-4000-8000-000000000003';
const CALEB_ID = '20000000-0000-4000-8000-000000000005';
const ELENA_ID = '20000000-0000-4000-8000-000000000007';
const SAM_ID = '20000000-0000-4000-8000-000000000008';
const POS_DRUMS = '11000000-0000-4000-8000-000000000002';
const POS_CHOREO = '11000000-0000-4000-8000-000000000008';
const POS_LIGHTS = '12000000-0000-4000-8000-000000000002';
const POS_GREETER = '13000000-0000-4000-8000-000000000002';

describe('Assignments API integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('allows Music Lead to assign and remove a Music slot cleanly', async () => {
    const res = await POST(
      new Request(`http://localhost/api/v1/services/${SVC_SUNDAY_1}/assignments`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
          'x-request-id': 'req_asn_ok',
        },
        body: JSON.stringify({ positionId: POS_CHOREO, profileId: SAM_ID }),
      }),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );

    expect(res.status).toBe(201);
    expect(res.headers.get('x-request-id')).toBe('req_asn_ok');
    const created = assignmentResponseSchema.parse(await res.json());
    expect(created.data.conflictOverride).toBe(false);

    const delRes = await deleteAssignment(
      new Request(`http://localhost/api/v1/assignments/${created.data.id}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'music_lead' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(delRes.status).toBe(200);
    deleteResourceResponseSchema.parse(await delRes.json());
  });

  it('blocks Music Lead from assigning Production slots with 403 FORBIDDEN_TEAM_SCOPE', async () => {
    const res = await POST(
      new Request(`http://localhost/api/v1/services/${SVC_SUNDAY_1}/assignments`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ positionId: POS_LIGHTS, profileId: SAM_ID }),
      }),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );
  });

  it('warns on double-booking with 409 and succeeds when allowConflictOverride is true', async () => {
    const conflictRes = await POST(
      new Request(`http://localhost/api/v1/services/${SVC_SUNDAY_1}/assignments`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'ushering_lead',
        },
        body: JSON.stringify({ positionId: POS_GREETER, profileId: CALEB_ID }),
      }),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );

    expect(conflictRes.status).toBe(409);
    const conflictErr = apiErrorResponseSchema.parse(await conflictRes.json());
    expect(conflictErr.error.code).toBe('CONFLICT_DOUBLE_BOOKED');

    const overrideRes = await POST(
      new Request(`http://localhost/api/v1/services/${SVC_SUNDAY_1}/assignments`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'ushering_lead',
        },
        body: JSON.stringify({
          positionId: POS_GREETER,
          profileId: CALEB_ID,
          allowConflictOverride: true,
        }),
      }),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );

    expect(overrideRes.status).toBe(201);
    const overrideData = assignmentResponseSchema.parse(await overrideRes.json());
    expect(overrideData.data.conflictOverride).toBe(true);
  });

  it('warns on blockout overlap with 409 CONFLICT_BLOCKOUT_DATE', async () => {
    const res = await POST(
      new Request(`http://localhost/api/v1/services/${SVC_MIDWEEK}/assignments`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({ positionId: POS_DRUMS, profileId: ELENA_ID }),
      }),
      { params: Promise.resolve({ id: SVC_MIDWEEK }) },
    );

    expect(res.status).toBe(409);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'CONFLICT_BLOCKOUT_DATE',
    );
  });
});
