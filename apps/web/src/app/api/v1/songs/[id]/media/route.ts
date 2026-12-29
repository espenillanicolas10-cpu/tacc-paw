import {
  createSongMediaRequestSchema,
  songMediaLinkSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  ApiHttpError,
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { addDemoSongMedia } from '@/lib/demo/songs';
import { createRequestSupabaseClient } from '@/lib/supabase/server';
import { addSupabaseSongMedia } from '@/lib/supabase/songs';

export const dynamic = 'force-dynamic';

export async function POST(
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
    const parsed = createSongMediaRequestSchema.safeParse(body);
    if (!parsed.success) {
      const hasUrlIssue = parsed.error.issues.some(
        (issue) => issue.path[0] === 'url',
      );
      if (hasUrlIssue) {
        throw new ApiHttpError(
          422,
          'INVALID_MEDIA_URL',
          'Media URL must be a valid https:// link matching the selected provider.',
          parsed.error.issues.map((issue) => ({
            field: issue.path.join('.') || undefined,
            code: issue.code,
            message: issue.message,
          })),
        );
      }
      throw parsed.error;
    }
    const created = session.demoPersona
      ? addDemoSongMedia(songId, session.actor, parsed.data)
      : await addSupabaseSongMedia(
          createRequestSupabaseClient(request),
          songId,
          session.actor,
          parsed.data,
        );

    return jsonSuccess(created, songMediaLinkSchema, {
      status: 201,
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
