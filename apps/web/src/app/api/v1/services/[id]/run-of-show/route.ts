import {
  createRunOfShowItemRequestSchema,
  runOfShowDataSchema,
  runOfShowItemSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import {
  createDemoRunOfShowItem,
  getDemoRunOfShow,
} from '@/lib/demo/run-of-show';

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
    const data = getDemoRunOfShow(parseUuidParam(id), session.actor);
    return jsonSuccess(data, runOfShowDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const serviceId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = createRunOfShowItemRequestSchema.parse(body);
    const created = createDemoRunOfShowItem(serviceId, session.actor, input);

    return jsonSuccess(created, runOfShowItemSchema, {
      status: 201,
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
