import { beforeEach, describe, expect, it } from 'vitest';
import {
  apiErrorResponseSchema,
  deleteResourceResponseSchema,
  pdfDownloadUrlResponseSchema,
  pdfUploadUrlResponseSchema,
  songMediaResponseSchema,
} from '@paw/shared';
import { resetDemoStore } from '@/lib/demo/store';
import { GET as getPdfDownload } from '../pdf-download-url/route';
import { POST as createPdfUpload } from '../pdf-upload-url/route';
import { DELETE as deleteMedia } from './[mediaId]/route';
import { POST as addMedia } from './route';

const SONG_FLAME = '40000000-0000-4000-8000-000000000001';
const SONG_STEADY = '40000000-0000-4000-8000-000000000002';

describe('Song media & PDF endpoints integration', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('allows Music Lead to add and remove rehearsal/choreo media links', async () => {
    const addRes = await addMedia(
      new Request(`http://localhost/api/v1/songs/${SONG_FLAME}/media`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
          'x-request-id': 'req_media_add',
        },
        body: JSON.stringify({
          provider: 'google_drive',
          category: 'dance_choreo',
          label: 'Sunday Choreo',
          url: 'https://drive.google.com/file/d/sample',
        }),
      }),
      { params: Promise.resolve({ id: SONG_FLAME }) },
    );

    expect(addRes.status).toBe(201);
    expect(addRes.headers.get('x-request-id')).toBe('req_media_add');
    const created = songMediaResponseSchema.parse(await addRes.json());

    const delRes = await deleteMedia(
      new Request(
        `http://localhost/api/v1/songs/${SONG_FLAME}/media/${created.data.id}`,
        {
          method: 'DELETE',
          headers: { 'x-paw-demo-persona': 'music_lead' },
        },
      ),
      { params: Promise.resolve({ id: SONG_FLAME, mediaId: created.data.id }) },
    );
    expect(delRes.status).toBe(200);
    deleteResourceResponseSchema.parse(await delRes.json());
  });

  it('validates PDF upload URL requests and serves download URLs', async () => {
    const badRes = await createPdfUpload(
      new Request(`http://localhost/api/v1/songs/${SONG_STEADY}/pdf-upload-url`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ filename: 'notes.txt', sizeBytes: 1024 }),
      }),
      { params: Promise.resolve({ id: SONG_STEADY }) },
    );
    expect(badRes.status).toBe(400);

    const okRes = await createPdfUpload(
      new Request(`http://localhost/api/v1/songs/${SONG_STEADY}/pdf-upload-url`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({ filename: 'steady-anchor.pdf', sizeBytes: 42000 }),
      }),
      { params: Promise.resolve({ id: SONG_STEADY }) },
    );
    expect(okRes.status).toBe(200);
    pdfUploadUrlResponseSchema.parse(await okRes.json());

    const dlRes = await getPdfDownload(
      new Request(
        `http://localhost/api/v1/songs/${SONG_STEADY}/pdf-download-url`,
        { headers: { 'x-paw-demo-persona': 'member' } },
      ),
      { params: Promise.resolve({ id: SONG_STEADY }) },
    );
    expect(dlRes.status).toBe(200);
    pdfDownloadUrlResponseSchema.parse(await dlRes.json());
  });

  it('blocks Ushering Lead from adding media links with 403 FORBIDDEN_TEAM_SCOPE', async () => {
    const res = await addMedia(
      new Request(`http://localhost/api/v1/songs/${SONG_FLAME}/media`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'ushering_lead',
        },
        body: JSON.stringify({
          provider: 'youtube',
          label: 'Blocked',
          url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
        }),
      }),
      { params: Promise.resolve({ id: SONG_FLAME }) },
    );
    expect(res.status).toBe(403);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'FORBIDDEN_TEAM_SCOPE',
    );
  });

  it('returns 422 INVALID_MEDIA_URL for http:// or mismatched provider host', async () => {
    const res = await addMedia(
      new Request(`http://localhost/api/v1/songs/${SONG_FLAME}/media`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-paw-demo-persona': 'music_lead',
        },
        body: JSON.stringify({
          provider: 'youtube',
          label: 'Wrong host',
          url: 'https://evil.example.com/watch?v=123',
        }),
      }),
      { params: Promise.resolve({ id: SONG_FLAME }) },
    );

    expect(res.status).toBe(422);
    expect(apiErrorResponseSchema.parse(await res.json()).error.code).toBe(
      'INVALID_MEDIA_URL',
    );
  });
});
