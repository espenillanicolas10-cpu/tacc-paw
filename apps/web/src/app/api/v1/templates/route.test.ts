import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  deleteResourceResponseSchema,
  templateDetailResponseSchema,
  templatesListResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { DELETE, PATCH } from './[id]/route';
import { GET, POST } from './route';

describe('Templates API integration (/api/v1/templates)', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('lists 3 preloaded templates and enforces Lead create/edit vs Admin delete', async () => {
    const listRes = await GET(
      new Request('http://localhost/api/v1/templates', {
        headers: {
          'x-paw-demo-persona': 'member',
          'x-request-id': 'req_tpl_list',
        },
      }),
    );
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get('x-request-id')).toBe('req_tpl_list');
    const listBody = templatesListResponseSchema.parse(await listRes.json());
    expect(listBody.data).toHaveLength(3);

    const createRes = await POST(
      new Request('http://localhost/api/v1/templates', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'production_lead',
        },
        body: JSON.stringify({
          name: 'Easter Sunrise Service',
          defaultStart: '06:00',
          items: [
            {
              itemType: 'song',
              title: 'Sunrise Worship',
              durationSeconds: 600,
              cueTech: 'Gradual warm wash',
            },
          ],
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const created = templateDetailResponseSchema.parse(await createRes.json());

    const dupRes = await POST(
      new Request('http://localhost/api/v1/templates', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'production_lead',
        },
        body: JSON.stringify({
          name: 'easter sunrise service',
          items: [{ title: 'Item', durationSeconds: 300 }],
        }),
      }),
    );
    expect(dupRes.status).toBe(409);

    const patchRes = await PATCH(
      new Request(`http://localhost/api/v1/templates/${created.data.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'production_lead',
        },
        body: JSON.stringify({ description: 'Special sunrise flow' }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(patchRes.status).toBe(200);

    const leadDel = await DELETE(
      new Request(`http://localhost/api/v1/templates/${created.data.id}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'production_lead' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(leadDel.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await leadDel.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );

    const adminDel = await DELETE(
      new Request(`http://localhost/api/v1/templates/${created.data.id}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(adminDel.status).toBe(200);
    deleteResourceResponseSchema.parse(await adminDel.json());
  });

  it('blocks team leads from writing another team cues in templates (403)', async () => {
    const createRes = await POST(
      new Request('http://localhost/api/v1/templates', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          name: 'Cross-Team Cue Attempt',
          items: [
            {
              itemType: 'segment',
              title: 'Stage Test',
              durationSeconds: 300,
              cueTech: 'Should be denied',
            },
          ],
        }),
      }),
    );

    expect(createRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await createRes.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );

    const badUuidRes = await PATCH(
      new Request('http://localhost/api/v1/templates/not-a-uuid', {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({ description: 'Nope' }),
      }),
      { params: Promise.resolve({ id: 'not-a-uuid' }) },
    );
    expect(badUuidRes.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await badUuidRes.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('prevents erasing or duplicating unowned cues and leaves template unmutated on 403 (H2)', async () => {
    const listRes = await GET(
      new Request('http://localhost/api/v1/templates', {
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
    );
    const std = templatesListResponseSchema
      .parse(await listRes.json())
      .data.find((t) => t.name === 'Standard Sunday Service')!;
    const origName = std.name;

    // Attempt to wipe Tech cues while also renaming the template
    const wipeItems = std.items.map((item) => ({
      itemType: item.itemType,
      title: item.title,
      durationSeconds: item.durationSeconds,
      assigneeLabel: item.assigneeLabel,
      cueMusic: item.cueMusic,
      cueTech: null,
      cuePresentor: item.cuePresentor,
      cueUsher: item.cueUsher,
    }));
    const wipeRes = await PATCH(
      new Request(`http://localhost/api/v1/templates/${std.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ name: 'Should Not Stick', items: wipeItems }),
      }),
      { params: Promise.resolve({ id: std.id }) },
    );
    expect(wipeRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await wipeRes.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );

    // Confirm atomic rollback: name was NOT mutated
    const afterList = templatesListResponseSchema.parse(
      await (
        await GET(
          new Request('http://localhost/api/v1/templates', {
            headers: { 'x-paw-demo-persona': 'admin' },
          }),
        )
      ).json(),
    ).data;
    expect(afterList.find((t) => t.id === std.id)?.name).toBe(origName);

    // Attempt to duplicate an existing cueTech value onto an extra row
    const firstTechCue = std.items.find((i) => i.cueTech)?.cueTech ?? '';
    expect(firstTechCue.length).toBeGreaterThan(0);
    const dupItems = std.items.map((item) => ({
      itemType: item.itemType,
      title: item.title,
      durationSeconds: item.durationSeconds,
      assigneeLabel: item.assigneeLabel,
      cueMusic: item.cueMusic,
      cueTech: firstTechCue,
      cuePresentor: item.cuePresentor,
      cueUsher: item.cueUsher,
    }));
    const dupCueRes = await PATCH(
      new Request(`http://localhost/api/v1/templates/${std.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ items: dupItems }),
      }),
      { params: Promise.resolve({ id: std.id }) },
    );
    expect(dupCueRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await dupCueRes.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );
  });
});
