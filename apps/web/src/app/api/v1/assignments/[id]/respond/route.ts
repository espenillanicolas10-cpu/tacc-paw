import {
  respondAssignmentRequestSchema,
  serviceAssignmentSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { respondDemoAssignment } from '@/lib/demo/scheduling';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const assignmentId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = respondAssignmentRequestSchema.parse(body);
    const updated = respondDemoAssignment(assignmentId, session.actor, input);

    return jsonSuccess(updated, serviceAssignmentSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
