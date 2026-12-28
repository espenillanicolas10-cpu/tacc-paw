import { deleteResourceDataSchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { deleteDemoSongMedia } from '@/lib/demo/songs';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; mediaId: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id, mediaId } = await context.params;
    const result = deleteDemoSongMedia(
      parseUuidParam(id),
      parseUuidParam(mediaId, 'mediaId'),
      session.actor,
    );

    return jsonSuccess(result, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
