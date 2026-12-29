import {
  sendServiceNotifyDataSchema,
  sendServiceNotifyRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import { enforceRateLimit } from '@/lib/api/rate-limit';
import {
  ApiHttpError,
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { notifyDemoServiceTeam } from '@/lib/demo/notifications';
import { notifySupabaseServiceTeam } from '@/lib/supabase/notifications';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const serviceId = parseUuidParam(id);
    if (session.actor.role === 'member') {
      throw new ApiHttpError(
        403,
        'FORBIDDEN_ROLE',
        'Only Team Leads and Ministry Admins can dispatch service reminders.',
      );
    }
    enforceRateLimit(`service-notify:${session.actor.id}`, {
      limit: 10,
      windowMs: 60_000,
    });
    const raw = await request.text();
    const body = raw.trim() ? (JSON.parse(raw) as unknown) : {};
    const input = sendServiceNotifyRequestSchema.parse(body);
    const result = session.demoPersona
      ? await notifyDemoServiceTeam(serviceId, session.actor, input)
      : await notifySupabaseServiceTeam(
          createRequestSupabaseClient(request),
          serviceId,
          session.actor,
          input,
        );

    return jsonSuccess(result, sendServiceNotifyDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
