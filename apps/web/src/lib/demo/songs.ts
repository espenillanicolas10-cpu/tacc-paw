import crypto from 'node:crypto';
import { extractPlainLyrics } from '@paw/chord-engine';
import {
  can,
  getPermissionDenialCode,
  validateChordProSyntax,
  type CreateSongMediaRequest,
  type CreateSongRequest,
  type PdfDownloadUrlData,
  type PdfUploadUrlData,
  type PdfUploadUrlRequest,
  type RbacActor,
  type SongDetail,
  type SongLyricsData,
  type SongMediaLink,
  type SongsListData,
  type SongsQuery,
  type SongSummary,
  type UpdateSongRequest,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import {
  getInternalDemoStore,
  type DemoSongMediaRecord,
  type DemoSongRecord,
  type DemoStoreState,
} from './store';

function assertSongManage(actor: RbacActor) {
  if (!can(actor, 'song:manage')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'song:manage'),
      'Only Ministry Admins and Music Team Leads can manage songs and rehearsal media.',
    );
  }
}

function buildSummary(
  mediaCountBySongId: Map<string, number>,
  song: DemoSongRecord,
): SongSummary {
  const mediaCount = mediaCountBySongId.get(song.id) ?? 0;
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    defaultKey: song.defaultKey,
    bpm: song.bpm,
    timeSignature: song.timeSignature,
    ccliNumber: song.ccliNumber,
    tags: [...song.tags],
    hasPdf: Boolean(song.pdfStoragePath),
    mediaCount,
    updatedAt: song.updatedAt,
  };
}

function buildMediaDto(record: DemoSongMediaRecord): SongMediaLink {
  return {
    id: record.id,
    songId: record.songId,
    provider: record.provider,
    category: record.category,
    label: record.label,
    url: record.url,
    notes: record.notes,
    sortOrder: record.sortOrder,
    createdAt: record.createdAt,
  };
}

function buildDetail(store: DemoStoreState, song: DemoSongRecord): SongDetail {
  const mediaLinks = store.songMediaLinks
    .filter((m) => m.songId === song.id)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(buildMediaDto);
  const mediaCountMap = new Map([[song.id, mediaLinks.length]]);

  return {
    ...buildSummary(mediaCountMap, song),
    chordproContent: song.chordproContent,
    pdfStoragePath: song.pdfStoragePath,
    notes: song.notes,
    mediaLinks,
    createdAt: song.createdAt,
  };
}

export function listDemoSongs(query: SongsQuery): SongsListData {
  const store = getInternalDemoStore();
  const q = query.q?.toLowerCase();
  const tag = query.tag?.toLowerCase();
  const key = query.key?.toLowerCase();

  const tagSet = new Set<string>();
  for (const song of store.songs) {
    for (const t of song.tags) tagSet.add(t);
  }

  const mediaCountBySongId = new Map<string, number>();
  for (const media of store.songMediaLinks) {
    mediaCountBySongId.set(
      media.songId,
      (mediaCountBySongId.get(media.songId) ?? 0) + 1,
    );
  }

  const filtered = store.songs
    .filter((song) => {
      if (tag && !song.tags.some((t) => t.toLowerCase() === tag)) return false;
      if (key && song.defaultKey.toLowerCase() !== key) return false;
      if (q) {
        const hay =
          `${song.title} ${song.artist ?? ''} ${song.chordproContent}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  const start = (query.page - 1) * query.pageSize;
  const items = filtered
    .slice(start, start + query.pageSize)
    .map((song) => buildSummary(mediaCountBySongId, song));

  return {
    items,
    total: filtered.length,
    availableTags: Array.from(tagSet).sort(),
  };
}

export function getDemoSongDetail(songId: string): SongDetail {
  const store = getInternalDemoStore();
  const song = store.songs.find((s) => s.id === songId);
  if (!song) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }
  return buildDetail(store, song);
}

function assertValidChordPro(content: string) {
  const syntax = validateChordProSyntax(content);
  if (!syntax.valid) {
    throw new ApiHttpError(
      422,
      'INVALID_CHORDPRO',
      syntax.message ?? 'Invalid ChordPro syntax.',
      [
        {
          field: 'chordproContent',
          code: 'INVALID_CHORDPRO',
          message: syntax.message ?? 'Invalid ChordPro syntax.',
          context: syntax.line ? { line: syntax.line } : undefined,
        },
      ],
    );
  }
}

export function createDemoSong(
  actor: RbacActor,
  input: CreateSongRequest,
): SongDetail {
  assertSongManage(actor);
  assertValidChordPro(input.chordproContent);
  const store = getInternalDemoStore();
  const now = new Date().toISOString();

  const record: DemoSongRecord = {
    id: crypto.randomUUID(),
    title: input.title,
    artist: input.artist ?? null,
    defaultKey: input.defaultKey,
    bpm: input.bpm ?? null,
    timeSignature: input.timeSignature,
    ccliNumber: input.ccliNumber ?? null,
    tags: Array.from(new Set(input.tags.map((t) => t.toLowerCase()))),
    chordproContent: input.chordproContent,
    pdfStoragePath: null,
    notes: input.notes ?? null,
    createdBy: actor.id,
    createdAt: now,
    updatedAt: now,
  };

  store.songs.push(record);
  return buildDetail(store, record);
}

export function updateDemoSong(
  songId: string,
  actor: RbacActor,
  input: UpdateSongRequest,
): SongDetail {
  assertSongManage(actor);
  const store = getInternalDemoStore();
  const song = store.songs.find((s) => s.id === songId);
  if (!song) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }

  if (input.title !== undefined) song.title = input.title;
  if (input.artist !== undefined) song.artist = input.artist;
  if (input.defaultKey !== undefined) song.defaultKey = input.defaultKey;
  if (input.bpm !== undefined) song.bpm = input.bpm;
  if (input.timeSignature !== undefined) song.timeSignature = input.timeSignature;
  if (input.ccliNumber !== undefined) song.ccliNumber = input.ccliNumber;
  if (input.tags !== undefined) {
    song.tags = Array.from(new Set(input.tags.map((t) => t.toLowerCase())));
  }
  if (input.chordproContent !== undefined) {
    assertValidChordPro(input.chordproContent);
    song.chordproContent = input.chordproContent;
  }
  if (input.notes !== undefined) song.notes = input.notes;
  song.updatedAt = new Date().toISOString();

  return buildDetail(store, song);
}

export function deleteDemoSong(
  songId: string,
  actor: RbacActor,
): { deleted: true; id: string } {
  assertSongManage(actor);
  const store = getInternalDemoStore();
  const idx = store.songs.findIndex((s) => s.id === songId);
  if (idx === -1) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }
  store.songs.splice(idx, 1);
  store.songMediaLinks = store.songMediaLinks.filter((m) => m.songId !== songId);
  return { deleted: true, id: songId };
}

export function getDemoSongLyrics(
  songId: string,
  options: { key?: string; includeSectionHeaders: boolean },
): SongLyricsData {
  const store = getInternalDemoStore();
  const song = store.songs.find((s) => s.id === songId);
  if (!song) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }

  return {
    songId: song.id,
    title: song.title,
    key: options.key ?? song.defaultKey,
    plainLyrics: extractPlainLyrics(song.chordproContent, {
      includeSectionHeaders: options.includeSectionHeaders,
    }),
  };
}

export function addDemoSongMedia(
  songId: string,
  actor: RbacActor,
  input: CreateSongMediaRequest,
): SongMediaLink {
  assertSongManage(actor);
  const store = getInternalDemoStore();
  const song = store.songs.find((s) => s.id === songId);
  if (!song) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }

  const nextOrder =
    Math.max(
      0,
      ...store.songMediaLinks
        .filter((m) => m.songId === songId)
        .map((m) => m.sortOrder),
    ) + 1;

  const created: DemoSongMediaRecord = {
    id: crypto.randomUUID(),
    songId,
    provider: input.provider,
    category: input.category,
    label: input.label,
    url: input.url,
    notes: input.notes ?? null,
    sortOrder: nextOrder,
    createdAt: new Date().toISOString(),
  };
  store.songMediaLinks.push(created);
  song.updatedAt = created.createdAt;
  return buildMediaDto(created);
}

export function deleteDemoSongMedia(
  songId: string,
  mediaId: string,
  actor: RbacActor,
): { deleted: true; id: string } {
  assertSongManage(actor);
  const store = getInternalDemoStore();
  const idx = store.songMediaLinks.findIndex(
    (m) => m.id === mediaId && m.songId === songId,
  );
  if (idx === -1) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Media link not found.');
  }
  store.songMediaLinks.splice(idx, 1);
  return { deleted: true, id: mediaId };
}

export function createDemoPdfUploadUrl(
  songId: string,
  actor: RbacActor,
  input: PdfUploadUrlRequest,
): PdfUploadUrlData {
  assertSongManage(actor);
  const store = getInternalDemoStore();
  const song = store.songs.find((s) => s.id === songId);
  if (!song) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }

  const baseName = input.filename.split(/[\\/]/).pop() ?? '';
  if (baseName.includes('..')) {
    throw new ApiHttpError(
      400,
      'VALIDATION_ERROR',
      'Filename must not contain path traversal sequences.',
    );
  }
  const safeName = baseName
    .replace(/^\.+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-');
  if (safeName.length < 5 || !safeName.toLowerCase().endsWith('.pdf')) {
    throw new ApiHttpError(
      400,
      'VALIDATION_ERROR',
      'Invalid PDF filename.',
    );
  }
  const storagePath = `chord-pdfs/${songId}/${safeName}`;
  song.pdfStoragePath = storagePath;
  song.updatedAt = new Date().toISOString();

  return {
    uploadUrl: `https://demo-storage.tacc.local/upload/${encodeURIComponent(storagePath)}`,
    storagePath,
    expiresIn: 300,
  };
}

export function getDemoPdfDownloadUrl(songId: string): PdfDownloadUrlData {
  const store = getInternalDemoStore();
  const song = store.songs.find((s) => s.id === songId);
  if (!song) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }
  if (!song.pdfStoragePath) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'No PDF chart attached to this song.');
  }

  return {
    downloadUrl: `https://demo-storage.tacc.local/download/${encodeURIComponent(song.pdfStoragePath)}`,
    storagePath: song.pdfStoragePath,
    expiresIn: 300,
  };
}
