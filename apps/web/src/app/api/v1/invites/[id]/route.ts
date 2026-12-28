import { deleteInviteDataSchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { deleteDemoInvite } from '@/lib/demo/store';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'invite:manage');

    const { id } = await context.params;
    const result = deleteDemoInvite(parseUuidParam(id));
    return jsonSuccess(result, deleteInviteDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
