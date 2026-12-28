import { songLyricsDataSchema, songLyricsQuerySchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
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
    const songId = parseUuidParam(id);
    const url = new URL(request.url);
    const rawKey = url.searchParams.get('key')?.trim();
    const query = songLyricsQuerySchema.parse({
      key: rawKey ? rawKey : undefined,
      includeSectionHeaders:
        url.searchParams.get('includeSectionHeaders') !== 'false',
    });

    const lyrics = getDemoSongLyrics(songId, {
      key: query.key,
      includeSectionHeaders: query.includeSectionHeaders,
    });
    return jsonSuccess(lyrics, songLyricsDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
