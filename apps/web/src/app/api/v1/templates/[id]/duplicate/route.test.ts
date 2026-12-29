import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  templateDetailResponseSchema,
  templatesListResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { PATCH } from '../route';
import { GET } from '../../route';
import { POST } from './route';

describe('Template Duplicate API integration (POST /api/v1/templates/[id]/duplicate)', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  async function getStandardSundayTemplate() {
    const listRes = await GET(
      new Request('http://localhost/api/v1/templates', {
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
    );
    const list = templatesListResponseSchema.parse(await listRes.json()).data;
    const standard = list.find((t) => t.name === 'Standard Sunday Service');
    expect(standard).toBeDefined();
    return standard!;
  }

  it('lets a Team Lead clone a blueprint with all team cues intact and auto-increment copy names', async () => {
    const source = await getStandardSundayTemplate();

    const dup1Res = await POST(
      new Request(`http://localhost/api/v1/templates/${source.id}/duplicate`, {
        method: 'POST',
        headers: {
          'x-paw-demo-persona': 'production_lead',
          'x-request-id': 'req_tpl_dup_1',
        },
      }),
      { params: Promise.resolve({ id: source.id }) },
    );

    expect(dup1Res.status).toBe(201);
    expect(dup1Res.headers.get('content-type')).toContain('application/json');
    expect(dup1Res.headers.get('x-request-id')).toBe('req_tpl_dup_1');

    const dup1 = templateDetailResponseSchema.parse(await dup1Res.json());
    expect(dup1.meta.requestId).toBe('req_tpl_dup_1');
    expect(dup1.data.id).not.toBe(source.id);
    expect(dup1.data.name).toBe('Standard Sunday Service (Copy)');
    expect(dup1.data.items).toHaveLength(source.items.length);

    source.items.forEach((origItem, idx) => {
      const clonedItem = dup1.data.items[idx];
      expect(clonedItem).toBeDefined();
      expect(clonedItem?.id).not.toBe(origItem.id);
      expect(clonedItem?.templateId).toBe(dup1.data.id);
      expect(clonedItem?.cueMusic).toBe(origItem.cueMusic);
      expect(clonedItem?.cueTech).toBe(origItem.cueTech);
      expect(clonedItem?.cuePresentor).toBe(origItem.cuePresentor);
      expect(clonedItem?.cueUsher).toBe(origItem.cueUsher);
    });

    // Second duplicate without body auto-increments to (Copy 2)
    const dup2Res = await POST(
      new Request(`http://localhost/api/v1/templates/${source.id}/duplicate`, {
        method: 'POST',
        headers: { 'x-paw-demo-persona': 'production_lead' },
      }),
      { params: Promise.resolve({ id: source.id }) },
    );
    expect(dup2Res.status).toBe(201);
    const dup2 = templateDetailResponseSchema.parse(await dup2Res.json());
    expect(dup2.data.name).toBe('Standard Sunday Service (Copy 2)');

    // Production Lead can PATCH name and own Tech cues while keeping cloned Music/Usher cues unchanged
    const patchedItems = dup1.data.items.map((item, idx) => ({
      itemType: item.itemType,
      title: item.title,
      durationSeconds: item.durationSeconds,
      assigneeLabel: item.assigneeLabel,
      cueMusic: item.cueMusic,
      cueTech: idx === 0 ? 'Livestream audio check at 08:45' : item.cueTech,
      cuePresentor: item.cuePresentor,
      cueUsher: item.cueUsher,
    }));

    const patchOk = await PATCH(
      new Request(`http://localhost/api/v1/templates/${dup1.data.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'production_lead',
        },
        body: JSON.stringify({
          name: 'Sunday Livestream Variant',
          items: patchedItems,
        }),
      }),
      { params: Promise.resolve({ id: dup1.data.id }) },
    );
    expect(patchOk.status).toBe(200);
    const patched = templateDetailResponseSchema.parse(await patchOk.json());
    expect(patched.data.name).toBe('Sunday Livestream Variant');
    expect(patched.data.items[0]?.cueTech).toBe(
      'Livestream audio check at 08:45',
    );
    expect(patched.data.items[0]?.cueMusic).toBe(source.items[0]?.cueMusic);

    // Production Lead still gets 403 if trying to alter Music cues on the clone
    const tamperedItems = patchedItems.map((item, idx) => ({
      ...item,
      cueMusic: idx === 0 ? 'Unauthorized music edit' : item.cueMusic,
    }));
    const patchDenied = await PATCH(
      new Request(`http://localhost/api/v1/templates/${dup1.data.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'production_lead',
        },
        body: JSON.stringify({ items: tamperedItems }),
      }),
      { params: Promise.resolve({ id: dup1.data.id }) },
    );
    expect(patchDenied.status).toBe(403);
    expect(
      apiErrorResponseSchema.parse(await patchDenied.json()).error.code,
    ).toBe('FORBIDDEN_TEAM_SCOPE');
  });

  it('enforces RBAC, duplicate name conflicts, and validation errors', async () => {
    const source = await getStandardSundayTemplate();

    // Name collision -> 409
    const conflictRes = await POST(
      new Request(`http://localhost/api/v1/templates/${source.id}/duplicate`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({ name: source.name.toLowerCase() }),
      }),
      { params: Promise.resolve({ id: source.id }) },
    );
    expect(conflictRes.status).toBe(409);
    expect(
      apiErrorResponseSchema.parse(await conflictRes.json()).error.code,
    ).toBe('CONFLICT_DUPLICATE');

    // Member -> 403 FORBIDDEN_ROLE
    const memberRes = await POST(
      new Request(`http://localhost/api/v1/templates/${source.id}/duplicate`, {
        method: 'POST',
        headers: { 'x-paw-demo-persona': 'member' },
      }),
      { params: Promise.resolve({ id: source.id }) },
    );
    expect(memberRes.status).toBe(403);
    expect(
      apiErrorResponseSchema.parse(await memberRes.json()).error.code,
    ).toBe('FORBIDDEN_ROLE');

    // Pending -> 403 ACCOUNT_PENDING_APPROVAL
    const pendingRes = await POST(
      new Request(`http://localhost/api/v1/templates/${source.id}/duplicate`, {
        method: 'POST',
        headers: { 'x-paw-demo-persona': 'pending' },
      }),
      { params: Promise.resolve({ id: source.id }) },
    );
    expect(pendingRes.status).toBe(403);
    expect(
      apiErrorResponseSchema.parse(await pendingRes.json()).error.code,
    ).toBe('ACCOUNT_PENDING_APPROVAL');

    // Invalid UUID -> 400 VALIDATION_ERROR
    const badUuidRes = await POST(
      new Request('http://localhost/api/v1/templates/not-a-uuid/duplicate', {
        method: 'POST',
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: 'not-a-uuid' }) },
    );
    expect(badUuidRes.status).toBe(400);
    expect(
      apiErrorResponseSchema.parse(await badUuidRes.json()).error.code,
    ).toBe('VALIDATION_ERROR');

    // Invalid JSON -> 400 VALIDATION_ERROR
    const badJsonRes = await POST(
      new Request(`http://localhost/api/v1/templates/${source.id}/duplicate`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: '{bad',
      }),
      { params: Promise.resolve({ id: source.id }) },
    );
    expect(badJsonRes.status).toBe(400);
    expect(
      apiErrorResponseSchema.parse(await badJsonRes.json()).error.code,
    ).toBe('VALIDATION_ERROR');

    // Invalid body schema -> 400 VALIDATION_ERROR
    const badBodyRes = await POST(
      new Request(`http://localhost/api/v1/templates/${source.id}/duplicate`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'admin',
        },
        body: JSON.stringify({ name: 'a' }),
      }),
      { params: Promise.resolve({ id: source.id }) },
    );
    expect(badBodyRes.status).toBe(400);
    expect(
      apiErrorResponseSchema.parse(await badBodyRes.json()).error.code,
    ).toBe('VALIDATION_ERROR');

    // Unknown UUID -> 404 NOT_FOUND
    const missingId = '00000000-0000-4000-8000-000000000099';
    const notFoundRes = await POST(
      new Request(`http://localhost/api/v1/templates/${missingId}/duplicate`, {
        method: 'POST',
        headers: { 'x-paw-demo-persona': 'admin' },
      }),
      { params: Promise.resolve({ id: missingId }) },
    );
    expect(notFoundRes.status).toBe(404);
    expect(
      apiErrorResponseSchema.parse(await notFoundRes.json()).error.code,
    ).toBe('NOT_FOUND');
  });
});
