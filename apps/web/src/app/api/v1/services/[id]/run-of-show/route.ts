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
  requireAuthAsync,
} from '@/lib/auth/session';
import {
  createDemoRunOfShowItem,
  getDemoRunOfShow,
} from '@/lib/demo/run-of-show';
import {
  createSupabaseRunOfShowItem,
  getSupabaseRunOfShow,
} from '@/lib/supabase/run-of-show';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const serviceId = parseUuidParam(id);
    const data = session.demoPersona
      ? getDemoRunOfShow(serviceId, session.actor)
      : await getSupabaseRunOfShow(
          createRequestSupabaseClient(request),
          serviceId,
          session.actor,
        );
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
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const serviceId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = createRunOfShowItemRequestSchema.parse(body);
    const created = session.demoPersona
      ? createDemoRunOfShowItem(serviceId, session.actor, input)
      : await createSupabaseRunOfShowItem(
          createRequestSupabaseClient(request),
          serviceId,
          session.actor,
          input,
        );

    return jsonSuccess(created, runOfShowItemSchema, {
      status: 201,
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
