import {
  pushSubscribeRequestSchema,
  pushSubscriptionStatusSchema,
  pushUnsubscribeRequestSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import {
  subscribeDemoPush,
  unsubscribeDemoPush,
} from '@/lib/demo/notifications';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const body: unknown = await request.json();
    const input = pushSubscribeRequestSchema.parse(body);
    const status = subscribeDemoPush(session.actor, input);

    return jsonSuccess(status, pushSubscriptionStatusSchema, {
      status: 201,
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const body: unknown = await request.json();
    const input = pushUnsubscribeRequestSchema.parse(body);
    const status = unsubscribeDemoPush(session.actor, input.endpoint);

    return jsonSuccess(status, pushSubscriptionStatusSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
