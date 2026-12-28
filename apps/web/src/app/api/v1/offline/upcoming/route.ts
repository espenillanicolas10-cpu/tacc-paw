import {
  offlineSnapshotDataSchema,
  offlineUpcomingQuerySchema,
} from '@paw/shared';
import { parseOptionalPositiveIntParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { getDemoOfflineUpcomingBundle } from '@/lib/demo/notifications';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = offlineUpcomingQuerySchema.parse({
      days: parseOptionalPositiveIntParam(url.searchParams.get('days')),
    });

    const bundle = getDemoOfflineUpcomingBundle(session.actor, query.days);
    return jsonSuccess(bundle, offlineSnapshotDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
