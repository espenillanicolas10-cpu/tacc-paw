import { deleteResourceDataSchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { deleteDemoSongMedia } from '@/lib/demo/songs';
import { createRequestSupabaseClient } from '@/lib/supabase/server';
import { deleteSupabaseSongMedia } from '@/lib/supabase/songs';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; mediaId: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id, mediaId } = await context.params;
    const songId = parseUuidParam(id);
    const validMediaId = parseUuidParam(mediaId, 'mediaId');
    const result = session.demoPersona
      ? deleteDemoSongMedia(songId, validMediaId, session.actor)
      : await deleteSupabaseSongMedia(
          createRequestSupabaseClient(request),
          songId,
          validMediaId,
          session.actor,
        );

    return jsonSuccess(result, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
