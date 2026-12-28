import { meDataSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import { handleRouteError, requireAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    return jsonSuccess(session.me, meDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
