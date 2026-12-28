import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  conflictsCheckResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET } from './route';

const SVC_SUNDAY_1 = '60000000-0000-4000-8000-000000000001';
const SVC_MIDWEEK = '60000000-0000-4000-8000-000000000003';
const CALEB_ID = '20000000-0000-4000-8000-000000000005';
const ELENA_ID = '20000000-0000-4000-8000-000000000007';

describe('GET /api/v1/services/[id]/conflicts integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('reports double-booking for Caleb on Sunday 1st Service', async () => {
    const res = await GET(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_1}/conflicts?profileId=${CALEB_ID}`,
        {
          headers: {
            'x-paw-demo-persona': 'music_lead',
            'x-request-id': 'req_conf_01',
          },
        },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('req_conf_01');
    const parsed = conflictsCheckResponseSchema.parse(await res.json());
    expect(parsed.data.hasConflicts).toBe(true);
    expect(parsed.data.doubleBookings).toHaveLength(1);
  });

  it('reports blockout overlap for Elena on Midweek Prayer', async () => {
    const res = await GET(
      new Request(
        `http://localhost/api/v1/services/${SVC_MIDWEEK}/conflicts?profileId=${ELENA_ID}`,
        { headers: { 'x-paw-demo-persona': 'admin' } },
      ),
      { params: Promise.resolve({ id: SVC_MIDWEEK }) },
    );

    expect(res.status).toBe(200);
    const parsed = conflictsCheckResponseSchema.parse(await res.json());
    expect(parsed.data.blockouts).toHaveLength(1);
    expect(parsed.data.blockouts[0]?.code).toBe('CONFLICT_BLOCKOUT_DATE');
  });

  it('forbids regular members with 403 FORBIDDEN_ROLE', async () => {
    const res = await GET(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_1}/conflicts?profileId=${CALEB_ID}`,
        { headers: { 'x-paw-demo-persona': 'member' } },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );
  });

  it('enforces team scope when positionId is supplied', async () => {
    const POS_LIGHTS = '12000000-0000-4000-8000-000000000002';
    const res = await GET(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_1}/conflicts?profileId=${CALEB_ID}&positionId=${POS_LIGHTS}`,
        { headers: { 'x-paw-demo-persona': 'music_lead' } },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );

    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );
  });
});
