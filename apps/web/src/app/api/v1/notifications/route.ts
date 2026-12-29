import {
  notificationsListDataSchema,
  notificationsQuerySchema,
} from '@paw/shared';
import { parseOptionalPositiveIntParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { listDemoNotifications } from '@/lib/demo/notifications';
import { listSupabaseNotifications } from '@/lib/supabase/notifications';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = notificationsQuerySchema.parse({
      unreadOnly: url.searchParams.get('unreadOnly') === 'true',
      page: parseOptionalPositiveIntParam(url.searchParams.get('page')),
      pageSize: parseOptionalPositiveIntParam(url.searchParams.get('pageSize')),
    });

    const { data, total } = session.demoPersona
      ? listDemoNotifications(session.actor, query)
      : await listSupabaseNotifications(
          createRequestSupabaseClient(request),
          session.actor,
          query,
        );
    return jsonSuccess(data, notificationsListDataSchema, {
      requestId,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
      },
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
