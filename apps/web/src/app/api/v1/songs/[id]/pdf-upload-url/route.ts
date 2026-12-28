import {
  pdfUploadUrlDataSchema,
  pdfUploadUrlRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { createDemoPdfUploadUrl } from '@/lib/demo/songs';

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
    const songId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = pdfUploadUrlRequestSchema.parse(body);
    const data = createDemoPdfUploadUrl(songId, session.actor, input);

    return jsonSuccess(data, pdfUploadUrlDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
