import { shareTextDataSchema, shareTextQuerySchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { getDemoServiceShareText } from '@/lib/demo/swaps';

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
    const serviceId = parseUuidParam(id);
    const url = new URL(request.url);
    const includeRehearsalParam = url.searchParams.get('includeRehearsal');
    const query = shareTextQuerySchema.parse({
      format: url.searchParams.get('format') ?? undefined,
      includeRehearsal:
        includeRehearsalParam === null
          ? undefined
          : includeRehearsalParam !== 'false',
    });

    const data = getDemoServiceShareText(serviceId, session.actor, query);
    return jsonSuccess(data, shareTextDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
