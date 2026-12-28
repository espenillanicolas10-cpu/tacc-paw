import { songLyricsDataSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { getDemoSongLyrics } from '@/lib/demo/songs';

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
    const url = new URL(request.url);
    const key = url.searchParams.get('key')?.trim() || undefined;
    const includeHeaders =
      url.searchParams.get('includeSectionHeaders') !== 'false';

    const lyrics = getDemoSongLyrics(id, {
      key,
      includeSectionHeaders: includeHeaders,
    });
    return jsonSuccess(lyrics, songLyricsDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
