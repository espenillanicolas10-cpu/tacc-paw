import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  runOfShowItemResponseSchema,
  runOfShowResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { PATCH as patchItem } from '../../../run-of-show/[itemId]/route';
import { POST as applyTemplate } from '../apply-template/route';
import { PUT as reorderRos } from './reorder/route';
import { GET } from './route';

const SVC_SUNDAY_1 = '60000000-0000-4000-8000-000000000001';
const SVC_SUNDAY_2 = '60000000-0000-4000-8000-000000000002';
const ROS_ITEM_2 = '35000000-0000-4000-8000-000000000002';
const TPL_COMMUNION = '30000000-0000-4000-8000-000000000002';

describe('Run-of-Show API integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('computes timeline timestamps and exposes song effectiveKey', async () => {
    const res = await GET(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_1}/run-of-show`,
        {
          headers: {
            'x-paw-demo-persona': 'member',
            'x-request-id': 'req_ros_01',
          },
        },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('req_ros_01');
    const parsed = runOfShowResponseSchema.parse(await res.json());
    expect(parsed.data.items).toHaveLength(6);
    expect(parsed.data.items[0]?.startTimestamp).toBe('09:00');
    expect(parsed.data.items[1]?.startTimestamp).toBe('09:05');
    expect(parsed.data.items[1]?.effectiveKey).toBe('A'); // Override from default G!
  });

  it('enforces per-team cue column RBAC across Music, Production, and Ushering Leads', async () => {
    const musicOk = await patchItem(
      new Request(`http://localhost/api/v1/run-of-show/${ROS_ITEM_2}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ cueMusic: 'Acoustic intro in A' }),
      }),
      { params: Promise.resolve({ itemId: ROS_ITEM_2 }) },
    );
    expect(musicOk.status).toBe(200);
    expect(runOfShowItemResponseSchema.parse(await musicOk.json()).data.cueMusic).toBe(
      'Acoustic intro in A',
    );

    const musicBlockedTech = await patchItem(
      new Request(`http://localhost/api/v1/run-of-show/${ROS_ITEM_2}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ cueTech: 'Wrong team!' }),
      }),
      { params: Promise.resolve({ itemId: ROS_ITEM_2 }) },
    );
    expect(musicBlockedTech.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await musicBlockedTech.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );

    const prodOk = await patchItem(
      new Request(`http://localhost/api/v1/run-of-show/${ROS_ITEM_2}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'production_lead',
        },
        body: JSON.stringify({ cuePresentor: 'Updated lyrics cue' }),
      }),
      { params: Promise.resolve({ itemId: ROS_ITEM_2 }) },
    );
    expect(prodOk.status).toBe(200);

    const usherOk = await patchItem(
      new Request(`http://localhost/api/v1/run-of-show/${ROS_ITEM_2}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'ushering_lead',
        },
        body: JSON.stringify({ cueUsher: 'Open side doors' }),
      }),
      { params: Promise.resolve({ itemId: ROS_ITEM_2 }) },
    );
    expect(usherOk.status).toBe(200);
  });

  it('reorders timeline items and applies a template cleanly', async () => {
    const initialRes = await GET(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_1}/run-of-show`,
        { headers: { 'x-paw-demo-persona': 'admin' } },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );
    const initial = runOfShowResponseSchema.parse(await initialRes.json());
    const reversed = [...initial.data.items].reverse().map((i) => i.id);

    const badReorder = await reorderRos(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_1}/run-of-show/reorder`,
        {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'admin',
          },
          body: JSON.stringify({ orderedItemIds: reversed.slice(0, 2) }),
        },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );
    expect(badReorder.status).toBe(400);

    const okReorder = await reorderRos(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_1}/run-of-show/reorder`,
        {
          method: 'PUT',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'music_lead',
          },
          body: JSON.stringify({ orderedItemIds: reversed }),
        },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );
    expect(okReorder.status).toBe(200);
    const reordered = runOfShowResponseSchema.parse(await okReorder.json());
    expect(reordered.data.items[0]?.id).toBe(reversed[0]);

    const applyRes = await applyTemplate(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_2}/apply-template`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'ushering_lead',
          },
          body: JSON.stringify({ templateId: TPL_COMMUNION, mode: 'replace' }),
        },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_2 }) },
    );
    expect(applyRes.status).toBe(200);
    const applied = runOfShowResponseSchema.parse(await applyRes.json());
    expect(applied.data.items).toHaveLength(2);
    expect(applied.data.startTime).toBe('11:00');
  });

  it('supports insertAt on POST run-of-show and validates itemId UUID', async () => {
    const { POST: addRosItem } = await import('./route');
    const insertRes = await addRosItem(
      new Request(
        `http://localhost/api/v1/services/${SVC_SUNDAY_1}/run-of-show`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-paw-demo-persona': 'admin',
          },
          body: JSON.stringify({
            itemType: 'header',
            title: 'Pre-Service Call',
            durationSeconds: 0,
            insertAt: 1,
          }),
        },
      ),
      { params: Promise.resolve({ id: SVC_SUNDAY_1 }) },
    );
    expect(insertRes.status).toBe(201);
    expect(runOfShowItemResponseSchema.parse(await insertRes.json()).data.sortOrder).toBe(1);

    const badItemRes = await patchItem(
      new Request('http://localhost/api/v1/run-of-show/not-a-uuid', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({ title: 'Nope' }),
      }),
      { params: Promise.resolve({ itemId: 'not-a-uuid' }) },
    );
    expect(badItemRes.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await badItemRes.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );
  });
});
