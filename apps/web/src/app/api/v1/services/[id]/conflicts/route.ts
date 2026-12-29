import { conflictsCheckDataSchema, conflictsQuerySchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { checkDemoServiceConflicts } from '@/lib/demo/scheduling';
import { checkSupabaseServiceConflicts } from '@/lib/supabase/scheduling';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'blockout:view_all');

    const { id } = await context.params;
    const serviceId = parseUuidParam(id);
    const url = new URL(request.url);
    const query = conflictsQuerySchema.parse({
      profileId: url.searchParams.get('profileId') ?? undefined,
      positionId: url.searchParams.get('positionId') ?? undefined,
    });

    const report = session.demoPersona
      ? checkDemoServiceConflicts(
          serviceId,
          query.profileId,
          session.actor,
          query.positionId,
        )
      : await checkSupabaseServiceConflicts(
          createRequestSupabaseClient(request),
          serviceId,
          query.profileId,
          session.actor,
          query.positionId,
        );
    return jsonSuccess(report, conflictsCheckDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
