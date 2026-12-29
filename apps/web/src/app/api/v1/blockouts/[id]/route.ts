import { deleteResourceDataSchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { deleteDemoBlockout } from '@/lib/demo/scheduling';
import { deleteSupabaseBlockout } from '@/lib/supabase/scheduling';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const blockoutId = parseUuidParam(id);
    const deleted = session.demoPersona
      ? deleteDemoBlockout(blockoutId, session.actor)
      : await deleteSupabaseBlockout(
          createRequestSupabaseClient(request),
          blockoutId,
          session.actor,
        );

    return jsonSuccess(deleted, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
