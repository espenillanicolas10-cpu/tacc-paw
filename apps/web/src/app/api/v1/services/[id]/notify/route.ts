import {
  sendServiceNotifyDataSchema,
  sendServiceNotifyRequestSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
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
    const raw = await request.text();
    const body = raw.trim() ? (JSON.parse(raw) as unknown) : {};
    const input = sendServiceNotifyRequestSchema.parse(body);
    const result = await notifyDemoServiceTeam(id, session.actor, input);

    return jsonSuccess(result, sendServiceNotifyDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
