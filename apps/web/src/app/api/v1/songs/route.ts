import {
  createSongRequestSchema,
  songDetailSchema,
  songsListDataSchema,
  songsQuerySchema,
} from '@paw/shared';
import { parseOptionalPositiveIntParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { createDemoSong, listDemoSongs } from '@/lib/demo/songs';
import { createRequestSupabaseClient } from '@/lib/supabase/server';
import { createSupabaseSong, listSupabaseSongs } from '@/lib/supabase/songs';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = songsQuerySchema.parse({
      q: url.searchParams.get('q') ?? undefined,
      tag: url.searchParams.get('tag') ?? undefined,
      key: url.searchParams.get('key') ?? undefined,
      page: parseOptionalPositiveIntParam(url.searchParams.get('page')),
      pageSize: parseOptionalPositiveIntParam(url.searchParams.get('pageSize')),
    });

    const data = session.demoPersona
      ? listDemoSongs(query)
      : await listSupabaseSongs(createRequestSupabaseClient(request), query);
    return jsonSuccess(data, songsListDataSchema, {
      requestId,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: data.total,
      },
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const body: unknown = await request.json();
    const input = createSongRequestSchema.parse(body);
    const created = session.demoPersona
      ? createDemoSong(session.actor, input)
      : await createSupabaseSong(
          createRequestSupabaseClient(request),
          session.actor,
          input,
        );

    return jsonSuccess(created, songDetailSchema, { status: 201, requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
