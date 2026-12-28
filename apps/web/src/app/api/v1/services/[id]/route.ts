import {
  deleteResourceDataSchema,
  serviceDetailSchema,
  serviceSummarySchema,
  updateServiceRequestSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import {
  deleteDemoService,
  getDemoServiceDetail,
  updateDemoService,
} from '@/lib/demo/scheduling';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const detail = getDemoServiceDetail(id, session.actor);
    return jsonSuccess(detail, serviceDetailSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'service:edit');

    const { id } = await context.params;
    const body: unknown = await request.json();
    const input = updateServiceRequestSchema.parse(body);
    const updated = updateDemoService(id, session.actor.id, input);

    return jsonSuccess(updated, serviceSummarySchema, { requestId });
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
    assertCan(session.actor, 'service:delete');

    const { id } = await context.params;
    const deleted = deleteDemoService(id);

    return jsonSuccess(deleted, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
