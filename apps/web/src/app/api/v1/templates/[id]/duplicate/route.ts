import {
  duplicateTemplateRequestSchema,
  serviceTemplateSchema,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { duplicateDemoTemplate } from '@/lib/demo/run-of-show';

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
    const templateId = parseUuidParam(id);

    const rawBody = await request.text();
    let parsedBody: unknown = {};
    if (rawBody.trim().length > 0) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        throw new ApiHttpError(400, 'VALIDATION_ERROR', 'Invalid JSON body.');
      }
    }

    const input = duplicateTemplateRequestSchema.parse(parsedBody);
    const created = duplicateDemoTemplate(templateId, session.actor, input);

    return jsonSuccess(created, serviceTemplateSchema, {
      status: 201,
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
