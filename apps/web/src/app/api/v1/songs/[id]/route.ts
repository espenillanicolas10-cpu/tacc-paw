import {
  deleteResourceDataSchema,
  songDetailSchema,
  updateSongRequestSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import {
  deleteDemoSong,
  getDemoSongDetail,
  updateDemoSong,
} from '@/lib/demo/songs';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const song = getDemoSongDetail(id);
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
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const body: unknown = await request.json();
    const input = updateSongRequestSchema.parse(body);
    const updated = updateDemoSong(id, session.actor, input);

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
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const deleted = deleteDemoSong(id, session.actor);

    return jsonSuccess(deleted, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
