import {
  notificationsListDataSchema,
  notificationsQuerySchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { listDemoNotifications } from '@/lib/demo/notifications';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = notificationsQuerySchema.parse({
      unreadOnly: url.searchParams.get('unreadOnly') === 'true',
    });

    const data = listDemoNotifications(session.actor, query);
    return jsonSuccess(data, notificationsListDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
