import { applyTemplateRequestSchema, runOfShowDataSchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { applyDemoTemplateToService } from '@/lib/demo/run-of-show';
import { applySupabaseTemplateToService } from '@/lib/supabase/run-of-show';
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
    const body: unknown = await request.json();
    const input = applyTemplateRequestSchema.parse(body);
    const data = session.demoPersona
      ? applyDemoTemplateToService(serviceId, session.actor, input)
      : await applySupabaseTemplateToService(
          createRequestSupabaseClient(request),
          serviceId,
          session.actor,
          input,
        );

    return jsonSuccess(data, runOfShowDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
