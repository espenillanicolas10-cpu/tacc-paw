import {
  archivePositionDataSchema,
  positionSchema,
  updatePositionRequestSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { archiveDemoPosition, updateDemoPosition } from '@/lib/demo/store';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'position:manage');

    const { id } = await context.params;
    const body: unknown = await request.json();
    const input = updatePositionRequestSchema.parse(body);
    const updated = updateDemoPosition(id, input);

    return jsonSuccess(updated, positionSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'position:manage');

    const { id } = await context.params;
    const archived = archiveDemoPosition(id);

    return jsonSuccess(archived, archivePositionDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
