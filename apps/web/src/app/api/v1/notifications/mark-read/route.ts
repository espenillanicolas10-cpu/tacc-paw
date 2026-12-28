import { markReadDataSchema, markReadRequestSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { markDemoNotificationsRead } from '@/lib/demo/notifications';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const body: unknown = await request.json();
    const input = markReadRequestSchema.parse(body);
    const data = markDemoNotificationsRead(session.actor, input);

    return jsonSuccess(data, markReadDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
