import {
  memberDirectoryItemSchema,
  updateMemberPositionsRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { updateDemoMemberPositions } from '@/lib/demo/store';
import { updateSupabaseMemberPositions } from '@/lib/supabase/directory';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const memberId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = updateMemberPositionsRequestSchema.parse(body);
    const updated = session.demoPersona
      ? updateDemoMemberPositions(memberId, session.actor, input)
      : await updateSupabaseMemberPositions(
          createRequestSupabaseClient(request),
          memberId,
          session.actor,
          input,
        );

    return jsonSuccess(updated, memberDirectoryItemSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
