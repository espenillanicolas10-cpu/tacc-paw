import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@paw/db';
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
import { toIsoTimestamp } from './mappers';

type DbClient = SupabaseClient<Database>;
type SongRow = Database['public']['Tables']['songs']['Row'];
type SongMediaRow = Database['public']['Tables']['song_media_links']['Row'];

function mapDbError(
  error: { code?: string; message: string },
  fallback: string,
): never {
  if (error.code === '42501') {
    throw new ApiHttpError(
      403,
      'FORBIDDEN_TEAM_SCOPE',
      'Only Ministry Admins and Music Team Leads can manage songs and rehearsal media.',
    );
  }
  if (error.code === '23505') {
    throw new ApiHttpError(
      409,
      'CONFLICT_DUPLICATE',
      'A matching record already exists.',
    );
  }
  if (error.code === 'PGRST116') {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Requested record was not found.');
  }
  throw new ApiHttpError(500, 'INTERNAL_ERROR', `${fallback}: ${error.message}`);
}

function assertSongManage(actor: RbacActor) {
  if (!can(actor, 'song:manage')) {
    throw new ApiHttpError(
      403,
      getPermissionDenialCode(actor, 'song:manage'),
      'Only Ministry Admins and Music Team Leads can manage songs and rehearsal media.',
    );
  }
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

export function sanitizePdfFilename(filename: string): string {
  const baseName = filename.split(/[\\/]/).pop() ?? '';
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
    throw new ApiHttpError(400, 'VALIDATION_ERROR', 'Invalid PDF filename.');
  }
  return safeName;
}

export function stripBucketPrefix(storagePath: string, bucket: string): string {
  const cleaned = storagePath.replace(/^\/+/, '');
  const prefix = `${bucket}/`;
  return cleaned.startsWith(prefix) ? cleaned.slice(prefix.length) : cleaned;
}

function buildSummary(
  mediaCountBySongId: Map<string, number>,
  song: SongRow,
): SongSummary {
  return {
    id: song.id,
    title: song.title,
    artist: song.artist,
    defaultKey: song.default_key,
    bpm: song.bpm,
    timeSignature: song.time_signature,
    ccliNumber: song.ccli_number,
    tags: [...song.tags],
    hasPdf: Boolean(song.pdf_storage_path),
    mediaCount: mediaCountBySongId.get(song.id) ?? 0,
    updatedAt: toIsoTimestamp(song.updated_at),
  };
}

function buildMediaDto(row: SongMediaRow): SongMediaLink {
  return {
    id: row.id,
    songId: row.song_id,
    provider: row.provider,
    category: row.category,
    label: row.label,
    url: row.url,
    notes: row.notes,
    sortOrder: row.sort_order,
    createdAt: toIsoTimestamp(row.created_at),
  };
}

function buildDetail(song: SongRow, mediaRows: SongMediaRow[]): SongDetail {
  const mediaLinks = [...mediaRows]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(buildMediaDto);
  const mediaCountMap = new Map([[song.id, mediaLinks.length]]);

  return {
    ...buildSummary(mediaCountMap, song),
    chordproContent: song.chordpro_content,
    pdfStoragePath: song.pdf_storage_path,
    notes: song.notes,
    mediaLinks,
    createdAt: toIsoTimestamp(song.created_at),
  };
}

export async function listSupabaseSongs(
  supabase: DbClient,
  query: SongsQuery,
): Promise<SongsListData> {
  const [songsRes, mediaRes] = await Promise.all([
    supabase.from('songs').select('*').order('title', { ascending: true }),
    supabase.from('song_media_links').select('song_id'),
  ]);

  if (songsRes.error) mapDbError(songsRes.error, 'Failed to load songs');
  if (mediaRes.error) mapDbError(mediaRes.error, 'Failed to load song media');

  const songs = songsRes.data ?? [];
  const q = query.q?.toLowerCase();
  const tag = query.tag?.toLowerCase();
  const key = query.key?.toLowerCase();

  const tagSet = new Set<string>();
  for (const song of songs) {
    for (const t of song.tags) tagSet.add(t);
  }

  const mediaCountBySongId = new Map<string, number>();
  for (const media of mediaRes.data ?? []) {
    mediaCountBySongId.set(
      media.song_id,
      (mediaCountBySongId.get(media.song_id) ?? 0) + 1,
    );
  }

  const filtered = songs
    .filter((song) => {
      if (tag && !song.tags.some((t) => t.toLowerCase() === tag)) return false;
      if (key && song.default_key.toLowerCase() !== key) return false;
      if (q) {
        const hay =
          `${song.title} ${song.artist ?? ''} ${song.chordpro_content}`.toLowerCase();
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

export async function getSupabaseSongDetail(
  supabase: DbClient,
  songId: string,
): Promise<SongDetail> {
  const [songRes, mediaRes] = await Promise.all([
    supabase.from('songs').select('*').eq('id', songId).maybeSingle(),
    supabase
      .from('song_media_links')
      .select('*')
      .eq('song_id', songId)
      .order('sort_order', { ascending: true }),
  ]);

  if (songRes.error) mapDbError(songRes.error, 'Failed to load song');
  if (!songRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }
  if (mediaRes.error) mapDbError(mediaRes.error, 'Failed to load song media');

  return buildDetail(songRes.data, mediaRes.data ?? []);
}

export async function createSupabaseSong(
  supabase: DbClient,
  actor: RbacActor,
  input: CreateSongRequest,
): Promise<SongDetail> {
  assertSongManage(actor);
  assertValidChordPro(input.chordproContent);

  const { data, error } = await supabase
    .from('songs')
    .insert({
      title: input.title,
      artist: input.artist ?? null,
      default_key: input.defaultKey,
      bpm: input.bpm ?? null,
      time_signature: input.timeSignature,
      ccli_number: input.ccliNumber ?? null,
      tags: Array.from(new Set(input.tags.map((t) => t.toLowerCase()))),
      chordpro_content: input.chordproContent,
      notes: input.notes ?? null,
      created_by: actor.id,
    })
    .select('*')
    .single();

  if (error) mapDbError(error, 'Failed to create song');
  return buildDetail(data, []);
}

export async function updateSupabaseSong(
  supabase: DbClient,
  songId: string,
  actor: RbacActor,
  input: UpdateSongRequest,
): Promise<SongDetail> {
  assertSongManage(actor);

  const { data: existing, error: fetchError } = await supabase
    .from('songs')
    .select('id')
    .eq('id', songId)
    .maybeSingle();
  if (fetchError) mapDbError(fetchError, 'Failed to load song');
  if (!existing) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }

  const updatePayload: Database['public']['Tables']['songs']['Update'] = {};
  if (input.title !== undefined) updatePayload.title = input.title;
  if (input.artist !== undefined) updatePayload.artist = input.artist;
  if (input.defaultKey !== undefined) updatePayload.default_key = input.defaultKey;
  if (input.bpm !== undefined) updatePayload.bpm = input.bpm;
  if (input.timeSignature !== undefined) {
    updatePayload.time_signature = input.timeSignature;
  }
  if (input.ccliNumber !== undefined) updatePayload.ccli_number = input.ccliNumber;
  if (input.tags !== undefined) {
    updatePayload.tags = Array.from(new Set(input.tags.map((t) => t.toLowerCase())));
  }
  if (input.chordproContent !== undefined) {
    assertValidChordPro(input.chordproContent);
    updatePayload.chordpro_content = input.chordproContent;
  }
  if (input.notes !== undefined) updatePayload.notes = input.notes;

  const [updateRes, mediaRes] = await Promise.all([
    supabase
      .from('songs')
      .update(updatePayload)
      .eq('id', songId)
      .select('*')
      .single(),
    supabase
      .from('song_media_links')
      .select('*')
      .eq('song_id', songId)
      .order('sort_order', { ascending: true }),
  ]);

  if (updateRes.error) mapDbError(updateRes.error, 'Failed to update song');
  if (mediaRes.error) mapDbError(mediaRes.error, 'Failed to load song media');

  return buildDetail(updateRes.data, mediaRes.data ?? []);
}

export async function deleteSupabaseSong(
  supabase: DbClient,
  songId: string,
  actor: RbacActor,
): Promise<{ deleted: true; id: string }> {
  assertSongManage(actor);

  const { data, error } = await supabase
    .from('songs')
    .delete()
    .eq('id', songId)
    .select('id')
    .maybeSingle();

  if (error) mapDbError(error, 'Failed to delete song');
  if (!data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }

  return { deleted: true, id: data.id };
}

export async function getSupabaseSongLyrics(
  supabase: DbClient,
  songId: string,
  options: { key?: string; includeSectionHeaders: boolean },
): Promise<SongLyricsData> {
  const { data: song, error } = await supabase
    .from('songs')
    .select('id, title, default_key, chordpro_content')
    .eq('id', songId)
    .maybeSingle();

  if (error) mapDbError(error, 'Failed to load song lyrics');
  if (!song) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }

  return {
    songId: song.id,
    title: song.title,
    key: options.key ?? song.default_key,
    plainLyrics: extractPlainLyrics(song.chordpro_content, {
      includeSectionHeaders: options.includeSectionHeaders,
    }),
  };
}

export async function addSupabaseSongMedia(
  supabase: DbClient,
  songId: string,
  actor: RbacActor,
  input: CreateSongMediaRequest,
): Promise<SongMediaLink> {
  assertSongManage(actor);

  const [songRes, existingRes] = await Promise.all([
    supabase.from('songs').select('id').eq('id', songId).maybeSingle(),
    supabase.from('song_media_links').select('sort_order').eq('song_id', songId),
  ]);

  if (songRes.error) mapDbError(songRes.error, 'Failed to load song');
  if (!songRes.data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }
  if (existingRes.error) {
    mapDbError(existingRes.error, 'Failed to inspect song media');
  }

  const nextOrder =
    (existingRes.data ?? []).reduce(
      (max, m) => (m.sort_order > max ? m.sort_order : max),
      0,
    ) + 1;

  const { data, error } = await supabase
    .from('song_media_links')
    .insert({
      song_id: songId,
      provider: input.provider,
      category: input.category,
      label: input.label,
      url: input.url,
      notes: input.notes ?? null,
      sort_order: nextOrder,
      created_by: actor.id,
    })
    .select('*')
    .single();

  if (error) mapDbError(error, 'Failed to add song media link');

  await supabase
    .from('songs')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', songId);

  return buildMediaDto(data);
}

export async function deleteSupabaseSongMedia(
  supabase: DbClient,
  songId: string,
  mediaId: string,
  actor: RbacActor,
): Promise<{ deleted: true; id: string }> {
  assertSongManage(actor);

  const { data, error } = await supabase
    .from('song_media_links')
    .delete()
    .eq('id', mediaId)
    .eq('song_id', songId)
    .select('id')
    .maybeSingle();

  if (error) mapDbError(error, 'Failed to delete song media link');
  if (!data) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Media link not found.');
  }

  return { deleted: true, id: data.id };
}

export async function createSupabasePdfUploadUrl(
  supabase: DbClient,
  songId: string,
  actor: RbacActor,
  input: PdfUploadUrlRequest,
): Promise<PdfUploadUrlData> {
  assertSongManage(actor);

  const { data: song, error: songError } = await supabase
    .from('songs')
    .select('id')
    .eq('id', songId)
    .maybeSingle();
  if (songError) mapDbError(songError, 'Failed to load song');
  if (!song) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }

  const safeName = sanitizePdfFilename(input.filename);
  const objectPath = `${songId}/${safeName}`;
  const storagePath = `chord-pdfs/${objectPath}`;

  const { data: signed, error: storageError } = await supabase.storage
    .from('chord-pdfs')
    .createSignedUploadUrl(objectPath, { upsert: true });

  if (storageError || !signed) {
    throw new ApiHttpError(
      500,
      'INTERNAL_ERROR',
      `Failed to generate signed PDF upload URL: ${storageError?.message ?? 'Unknown error'}`,
    );
  }

  const { error: updateError } = await supabase
    .from('songs')
    .update({ pdf_storage_path: storagePath })
    .eq('id', songId);
  if (updateError) mapDbError(updateError, 'Failed to save PDF storage path');

  return {
    uploadUrl: signed.signedUrl,
    storagePath,
    expiresIn: 7200,
  };
}

export async function getSupabasePdfDownloadUrl(
  supabase: DbClient,
  songId: string,
): Promise<PdfDownloadUrlData> {
  const { data: song, error } = await supabase
    .from('songs')
    .select('id, pdf_storage_path')
    .eq('id', songId)
    .maybeSingle();

  if (error) mapDbError(error, 'Failed to load song');
  if (!song) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'Song not found.');
  }
  if (!song.pdf_storage_path) {
    throw new ApiHttpError(404, 'NOT_FOUND', 'No PDF chart attached to this song.');
  }

  const objectPath = stripBucketPrefix(song.pdf_storage_path, 'chord-pdfs');
  const { data: signed, error: storageError } = await supabase.storage
    .from('chord-pdfs')
    .createSignedUrl(objectPath, 300);

  if (storageError || !signed) {
    throw new ApiHttpError(
      500,
      'INTERNAL_ERROR',
      `Failed to generate signed PDF download URL: ${storageError?.message ?? 'Unknown error'}`,
    );
  }

  return {
    downloadUrl: signed.signedUrl,
    storagePath: song.pdf_storage_path,
    expiresIn: 300,
  };
}
