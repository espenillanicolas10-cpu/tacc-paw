import { z } from 'zod';
import { teamWithPositionsSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { listDemoTeams } from '@/lib/demo/store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const includeArchived =
      url.searchParams.get('includeArchived') === 'true' &&
      session.actor.role === 'ministry_admin';

    const teams = listDemoTeams(includeArchived);
    return jsonSuccess(teams, z.array(teamWithPositionsSchema), { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
