import { meDataSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireAuth,
} from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    assertCan(session.actor, 'me:read');
    return jsonSuccess(session.me, meDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
