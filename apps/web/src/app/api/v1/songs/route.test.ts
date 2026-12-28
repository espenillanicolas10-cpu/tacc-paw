import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  deleteResourceResponseSchema,
  songDetailResponseSchema,
  songLyricsResponseSchema,
  songsListResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET as getLyrics } from './[id]/lyrics/route';
import { DELETE, GET as getSong, PATCH } from './[id]/route';
import { GET, POST } from './route';

const SONG_FLAME = '40000000-0000-4000-8000-000000000001';

describe('Songs API integration (/api/v1/songs)', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('lists and filters songs by tag/key/search for active members', async () => {
    const res = await GET(
      new Request('http://localhost/api/v1/songs?tag=dance', {
        headers: {
          'x-paw-demo-persona': 'member',
          'x-request-id': 'req_songs_list',
        },
      }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('req_songs_list');
    const parsed = songsListResponseSchema.parse(await res.json());
    expect(parsed.data.items).toHaveLength(1);
    expect(parsed.data.items[0]?.title).toBe('Rise and Praise');
  });

  it('allows Music Lead to create, update, and delete a song', async () => {
    const createRes = await POST(
      new Request('http://localhost/api/v1/songs', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          title: 'Light of Dawn',
          artist: 'TACC',
          defaultKey: 'E',
          bpm: 76,
          tags: ['worship'],
          chordproContent: '[Verse 1]\n[E]Shine down on [A]us',
        }),
      }),
    );

    expect(createRes.status).toBe(201);
    const created = songDetailResponseSchema.parse(await createRes.json());

    const patchRes = await PATCH(
      new Request(`http://localhost/api/v1/songs/${created.data.id}`, {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ defaultKey: 'F', bpm: 80 }),
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(patchRes.status).toBe(200);
    expect(songDetailResponseSchema.parse(await patchRes.json()).data.defaultKey).toBe('F');

    const delRes = await DELETE(
      new Request(`http://localhost/api/v1/songs/${created.data.id}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'music_lead' },
      }),
      { params: Promise.resolve({ id: created.data.id }) },
    );
    expect(delRes.status).toBe(200);
    deleteResourceResponseSchema.parse(await delRes.json());
  });

  it('blocks Production Lead with 403 FORBIDDEN_TEAM_SCOPE and Member with 403 FORBIDDEN_ROLE', async () => {
    const prodRes = await POST(
      new Request('http://localhost/api/v1/songs', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'production_lead',
        },
        body: JSON.stringify({ title: 'Unauthorized Song' }),
      }),
    );
    expect(prodRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await prodRes.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );

    const memberRes = await DELETE(
      new Request(`http://localhost/api/v1/songs/${SONG_FLAME}`, {
        method: 'DELETE',
        headers: { 'x-paw-demo-persona': 'member' },
      }),
      { params: Promise.resolve({ id: SONG_FLAME }) },
    );
    expect(memberRes.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await memberRes.json()).error.code).toBe(
      'FORBIDDEN_ROLE',
    );
  });

  it('serves song detail and clean Presentor lyrics without chords', async () => {
    const detailRes = await getSong(
      new Request(`http://localhost/api/v1/songs/${SONG_FLAME}`, {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
      { params: Promise.resolve({ id: SONG_FLAME }) },
    );
    expect(detailRes.status).toBe(200);
    songDetailResponseSchema.parse(await detailRes.json());

    const lyricsRes = await getLyrics(
      new Request(
        `http://localhost/api/v1/songs/${SONG_FLAME}/lyrics?key=A`,
        { headers: { 'x-paw-demo-persona': 'member' } },
      ),
      { params: Promise.resolve({ id: SONG_FLAME }) },
    );
    expect(lyricsRes.status).toBe(200);
    const parsed = songLyricsResponseSchema.parse(await lyricsRes.json());
    expect(parsed.data.key).toBe('A');
    expect(parsed.data.plainLyrics).not.toContain('[');
    expect(parsed.data.plainLyrics).toContain('We gather here with open hearts');

    const badKeyRes = await getLyrics(
      new Request(
        `http://localhost/api/v1/songs/${SONG_FLAME}/lyrics?key=INVALID`,
        { headers: { 'x-paw-demo-persona': 'member' } },
      ),
      { params: Promise.resolve({ id: SONG_FLAME }) },
    );
    expect(badKeyRes.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await badKeyRes.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('returns 400 for non-UUID id, 422 INVALID_CHORDPRO on bad syntax, and paginates songs', async () => {
    const badUuidRes = await getSong(
      new Request('http://localhost/api/v1/songs/not-a-uuid', {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
      { params: Promise.resolve({ id: 'not-a-uuid' }) },
    );
    expect(badUuidRes.status).toBe(400);
    expect(apiErrorResponseSchema.parse(await badUuidRes.json()).error.code).toBe(
      'VALIDATION_ERROR',
    );

    const badChordRes = await POST(
      new Request('http://localhost/api/v1/songs', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          title: 'Broken ChordPro',
          chordproContent: '[Verse 1\n[G]Missing closing bracket',
        }),
      }),
    );
    expect(badChordRes.status).toBe(422);
    expect(apiErrorResponseSchema.parse(await badChordRes.json()).error.code).toBe(
      'INVALID_CHORDPRO',
    );

    const pageRes = await GET(
      new Request('http://localhost/api/v1/songs?page=1&pageSize=2', {
        headers: { 'x-paw-demo-persona': 'member' },
      }),
    );
    expect(pageRes.status).toBe(200);
    const pageBody = songsListResponseSchema.parse(await pageRes.json());
    expect(pageBody.data.items).toHaveLength(2);
    expect(pageBody.data.total).toBeGreaterThanOrEqual(3);
    expect(pageBody.meta.page).toBe(1);
    expect(pageBody.meta.pageSize).toBe(2);
  });
});
