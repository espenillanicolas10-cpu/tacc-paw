import { beforeEach, describe, expect, it } from 'vitest';
import { apiErrorResponseSchema, shareTextResponseSchema } from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET } from './route';

const SVC_SUNDAY_1 = '60000000-0000-4000-8000-000000000001';
const SVC_MIDWEEK = '60000000-0000-4000-8000-000000000003';

describe('GET /api/v1/services/[id]/share-text integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('returns formatted lineup text for messenger and whatsapp', async () => {
    const res = await GET(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_1}/share-text?format=whatsapp&includeRehearsal=true`,
        {
          headers: {
            'x-paw-demo-persona': 'member',
            'x-request-id': 'req_share_01',
          },
        },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('req_share_01');
    const parsed = shareTextResponseSchema.parse(await res.json());
    expect(parsed.data.text).toContain('*TACC WORSHIP & SERVICES (PAW)*');
    expect(parsed.data.text).toContain('REHEARSAL SCHEDULE');
  });

  it('omits rehearsal section when includeRehearsal=false and blocks drafts for members', async () => {
    const res = await GET(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_1}/share-text?format=messenger&includeRehearsal=false`,
        { headers: { 'x-paw-demo-persona': 'member' } },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );
    const parsed = shareTextResponseSchema.parse(await res.json());
    expect(parsed.data.text).not.toContain('REHEARSAL SCHEDULE');

    const draftRes = await GET(
      new Request(
        `http://localhost/api/v1/services/${SVC_MIDWEEK}/share-text`,
        { headers: { 'x-paw-demo-persona': 'member' } },
      ),
      { params: Promise.resolve({ id: SVC_MIDWEEK }) },
    );
    expect(draftRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await draftRes.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );
  });
});
