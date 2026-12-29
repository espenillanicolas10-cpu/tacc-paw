import { markReadDataSchema, markReadRequestSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { markDemoNotificationsRead } from '@/lib/demo/notifications';
import { markSupabaseNotificationsRead } from '@/lib/supabase/notifications';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const body: unknown = await request.json();
    const input = markReadRequestSchema.parse(body);
    const data = session.demoPersona
      ? markDemoNotificationsRead(session.actor, input)
      : await markSupabaseNotificationsRead(
          createRequestSupabaseClient(request),
          session.actor,
          input,
        );

    return jsonSuccess(data, markReadDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
