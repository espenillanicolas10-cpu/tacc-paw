import {
  reorderRunOfShowRequestSchema,
  runOfShowDataSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { reorderDemoRunOfShow } from '@/lib/demo/run-of-show';

export const dynamic = 'force-dynamic';

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const body: unknown = await request.json();
    const input = reorderRunOfShowRequestSchema.parse(body);
    const updated = reorderDemoRunOfShow(
      id,
      session.actor,
      input.orderedItemIds,
    );

    return jsonSuccess(updated, runOfShowDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
