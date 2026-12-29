import {
  deleteResourceDataSchema,
  serviceDetailSchema,
  serviceSummarySchema,
  updateServiceRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import {
  assertCanPublishOrCancelService,
  deleteDemoService,
  getDemoServiceDetail,
  updateDemoService,
} from '@/lib/demo/scheduling';
import {
  assertCanPublishOrCancelSupabaseService,
  deleteSupabaseService,
  getSupabaseServiceDetail,
  updateSupabaseService,
} from '@/lib/supabase/scheduling';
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
    const detail = session.demoPersona
      ? getDemoServiceDetail(serviceId, session.actor)
      : await getSupabaseServiceDetail(
          createRequestSupabaseClient(request),
          serviceId,
          session.actor,
        );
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
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'service:edit');

    const { id } = await context.params;
    const serviceId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = updateServiceRequestSchema.parse(body);

    if (session.demoPersona) {
      if (input.status !== undefined) {
        assertCanPublishOrCancelService(session.actor, serviceId, input.status);
      }
      const updated = updateDemoService(serviceId, session.actor.id, input);
      return jsonSuccess(updated, serviceSummarySchema, { requestId });
    }

    const supabase = createRequestSupabaseClient(request);
    if (input.status !== undefined) {
      await assertCanPublishOrCancelSupabaseService(
        supabase,
        session.actor,
        serviceId,
        input.status,
      );
    }
    const updated = await updateSupabaseService(
      supabase,
      serviceId,
      session.actor,
      input,
    );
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
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'service:delete');

    const { id } = await context.params;
    const serviceId = parseUuidParam(id);
    const deleted = session.demoPersona
      ? deleteDemoService(serviceId)
      : await deleteSupabaseService(
          createRequestSupabaseClient(request),
          serviceId,
        );

    return jsonSuccess(deleted, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
