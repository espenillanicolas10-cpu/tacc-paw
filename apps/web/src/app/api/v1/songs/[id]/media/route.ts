import {
  createSongMediaRequestSchema,
  songMediaLinkSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { addDemoSongMedia } from '@/lib/demo/songs';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const body: unknown = await request.json();
    const input = createSongMediaRequestSchema.parse(body);
    const created = addDemoSongMedia(id, session.actor, input);

    return jsonSuccess(created, songMediaLinkSchema, {
      status: 201,
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
