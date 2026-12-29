import {
  respondAssignmentRequestSchema,
  serviceAssignmentSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { respondDemoAssignment } from '@/lib/demo/scheduling';
import { respondSupabaseAssignment } from '@/lib/supabase/scheduling';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const assignmentId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = respondAssignmentRequestSchema.parse(body);
    const updated = session.demoPersona
      ? respondDemoAssignment(assignmentId, session.actor, input)
      : await respondSupabaseAssignment(
          createRequestSupabaseClient(request),
          assignmentId,
          session.actor,
          input,
        );

    return jsonSuccess(updated, serviceAssignmentSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
