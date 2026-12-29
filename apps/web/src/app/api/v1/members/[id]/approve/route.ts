import {
  approveMemberRequestSchema,
  memberDirectoryItemSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { approveDemoMember } from '@/lib/demo/store';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'member:approve');

    const { id } = await context.params;
    const memberId = parseUuidParam(id);
    const raw = await request.text();
    const body = raw.trim() ? (JSON.parse(raw) as unknown) : {};
    const input = approveMemberRequestSchema.parse(body);
    const updated = approveDemoMember(
      memberId,
      session.actor.id,
      input.positionIds,
    );

    return jsonSuccess(updated, memberDirectoryItemSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
