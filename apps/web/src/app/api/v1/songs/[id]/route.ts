import {
  deleteResourceDataSchema,
  songDetailSchema,
  updateSongRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import {
  deleteDemoSong,
  getDemoSongDetail,
  updateDemoSong,
} from '@/lib/demo/songs';
import { createRequestSupabaseClient } from '@/lib/supabase/server';
import {
  deleteSupabaseSong,
  getSupabaseSongDetail,
  updateSupabaseSong,
} from '@/lib/supabase/songs';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const songId = parseUuidParam(id);
    const song = session.demoPersona
      ? getDemoSongDetail(songId)
      : await getSupabaseSongDetail(
          createRequestSupabaseClient(request),
          songId,
        );
    return jsonSuccess(song, songDetailSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const songId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = updateSongRequestSchema.parse(body);
    const updated = session.demoPersona
      ? updateDemoSong(songId, session.actor, input)
      : await updateSupabaseSong(
          createRequestSupabaseClient(request),
          songId,
          session.actor,
          input,
        );

    return jsonSuccess(updated, songDetailSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const songId = parseUuidParam(id);
    const deleted = session.demoPersona
      ? deleteDemoSong(songId, session.actor)
      : await deleteSupabaseSong(
          createRequestSupabaseClient(request),
          songId,
          session.actor,
        );

    return jsonSuccess(deleted, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
