import {
  offlineSnapshotDataSchema,
  offlineUpcomingQuerySchema,
} from '@paw/shared';
import { parseOptionalPositiveIntParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { getDemoOfflineUpcomingBundle } from '@/lib/demo/notifications';
import { getSupabaseOfflineUpcomingBundle } from '@/lib/supabase/notifications';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = offlineUpcomingQuerySchema.parse({
      days: parseOptionalPositiveIntParam(url.searchParams.get('days')),
    });

    const bundle = session.demoPersona
      ? getDemoOfflineUpcomingBundle(session.actor, query.days)
      : await getSupabaseOfflineUpcomingBundle(
          createRequestSupabaseClient(request),
          session.actor,
          query.days,
        );
    return jsonSuccess(bundle, offlineSnapshotDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
