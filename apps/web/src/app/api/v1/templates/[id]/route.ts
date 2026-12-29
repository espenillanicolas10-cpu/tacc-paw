import {
  deleteResourceDataSchema,
  serviceTemplateSchema,
  updateTemplateRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import {
  deleteDemoTemplate,
  getDemoTemplate,
  updateDemoTemplate,
} from '@/lib/demo/run-of-show';
import {
  deleteSupabaseTemplate,
  getSupabaseTemplate,
  updateSupabaseTemplate,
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
    const templateId = parseUuidParam(id);
    const tpl = session.demoPersona
      ? getDemoTemplate(templateId)
      : await getSupabaseTemplate(
          createRequestSupabaseClient(request),
          templateId,
        );
    return jsonSuccess(tpl, serviceTemplateSchema, { requestId });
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

    const { id } = await context.params;
    const templateId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = updateTemplateRequestSchema.parse(body);
    const updated = session.demoPersona
      ? updateDemoTemplate(templateId, session.actor, input)
      : await updateSupabaseTemplate(
          createRequestSupabaseClient(request),
          templateId,
          session.actor,
          input,
        );

    return jsonSuccess(updated, serviceTemplateSchema, { requestId });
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

    const { id } = await context.params;
    const templateId = parseUuidParam(id);
    const deleted = session.demoPersona
      ? deleteDemoTemplate(templateId, session.actor)
      : await deleteSupabaseTemplate(
          createRequestSupabaseClient(request),
          templateId,
          session.actor,
        );

    return jsonSuccess(deleted, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
