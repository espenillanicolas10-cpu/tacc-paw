import {
  memberDirectoryItemSchema,
  updateMemberRolesRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { updateDemoMemberRoles } from '@/lib/demo/store';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'member:manage_roles');

    const { id } = await context.params;
    const memberId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = updateMemberRolesRequestSchema.parse(body);
    const updated = updateDemoMemberRoles(memberId, input.role, input.ledTeamIds);

    return jsonSuccess(updated, memberDirectoryItemSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
