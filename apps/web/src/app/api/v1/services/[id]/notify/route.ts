import {
  sendServiceNotifyDataSchema,
  sendServiceNotifyRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import { enforceRateLimit } from '@/lib/api/rate-limit';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { notifyDemoServiceTeam } from '@/lib/demo/notifications';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const serviceId = parseUuidParam(id);
    enforceRateLimit(`service-notify:${session.actor.id}:${serviceId}`, {
      limit: 10,
      windowMs: 60_000,
    });
    const raw = await request.text();
    const body = raw.trim() ? (JSON.parse(raw) as unknown) : {};
    const input = sendServiceNotifyRequestSchema.parse(body);
    const result = await notifyDemoServiceTeam(serviceId, session.actor, input);

    return jsonSuccess(result, sendServiceNotifyDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
