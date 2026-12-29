import {
  createAssignmentRequestSchema,
  serviceAssignmentSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { createDemoAssignment } from '@/lib/demo/scheduling';
import { createSupabaseAssignment } from '@/lib/supabase/scheduling';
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
    const serviceId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = createAssignmentRequestSchema.parse(body);
    const created = session.demoPersona
      ? createDemoAssignment(serviceId, session.actor, input)
      : await createSupabaseAssignment(
          createRequestSupabaseClient(request),
          serviceId,
          session.actor,
          input,
        );

    return jsonSuccess(created, serviceAssignmentSchema, {
      status: 201,
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
