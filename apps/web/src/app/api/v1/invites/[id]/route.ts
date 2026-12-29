import { deleteInviteDataSchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { deleteDemoInvite } from '@/lib/demo/store';
import { deleteSupabaseInvite } from '@/lib/supabase/directory';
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
    assertCan(session.actor, 'invite:manage');

    const { id } = await context.params;
    const inviteId = parseUuidParam(id);
    const result = session.demoPersona
      ? deleteDemoInvite(inviteId)
      : await deleteSupabaseInvite(
          createRequestSupabaseClient(request),
          inviteId,
        );
    return jsonSuccess(result, deleteInviteDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
