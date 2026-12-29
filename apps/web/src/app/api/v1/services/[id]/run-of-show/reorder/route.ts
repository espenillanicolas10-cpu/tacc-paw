import {
  reorderRunOfShowRequestSchema,
  runOfShowDataSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { reorderDemoRunOfShow } from '@/lib/demo/run-of-show';
import { reorderSupabaseRunOfShow } from '@/lib/supabase/run-of-show';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function PUT(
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
    const input = reorderRunOfShowRequestSchema.parse(body);
    const updated = session.demoPersona
      ? reorderDemoRunOfShow(serviceId, session.actor, input.orderedItemIds)
      : await reorderSupabaseRunOfShow(
          createRequestSupabaseClient(request),
          serviceId,
          session.actor,
          input.orderedItemIds,
        );

    return jsonSuccess(updated, runOfShowDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
