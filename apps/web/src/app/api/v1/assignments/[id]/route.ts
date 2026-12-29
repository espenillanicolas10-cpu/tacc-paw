import { deleteResourceDataSchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { deleteDemoAssignment } from '@/lib/demo/scheduling';
import { deleteSupabaseAssignment } from '@/lib/supabase/scheduling';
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
    const assignmentId = parseUuidParam(id);
    const result = session.demoPersona
      ? deleteDemoAssignment(assignmentId, session.actor)
      : await deleteSupabaseAssignment(
          createRequestSupabaseClient(request),
          assignmentId,
          session.actor,
        );

    return jsonSuccess(result, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
