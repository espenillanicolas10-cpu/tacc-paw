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
  requireAuth,
} from '@/lib/auth/session';
import {
  deleteDemoTemplate,
  getDemoTemplate,
  updateDemoTemplate,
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
    const tpl = getDemoTemplate(parseUuidParam(id));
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
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const templateId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = updateTemplateRequestSchema.parse(body);
    const updated = updateDemoTemplate(templateId, session.actor, input);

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
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const deleted = deleteDemoTemplate(parseUuidParam(id), session.actor);

    return jsonSuccess(deleted, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
