import { deleteResourceDataSchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { deleteDemoAssignment } from '@/lib/demo/scheduling';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const result = deleteDemoAssignment(
      parseUuidParam(id),
      session.actor,
    );

    return jsonSuccess(result, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
