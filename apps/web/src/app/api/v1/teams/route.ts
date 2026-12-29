import { z } from 'zod';
import { teamWithPositionsSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { listDemoTeams } from '@/lib/demo/store';
import { listSupabaseTeams } from '@/lib/supabase/directory';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const includeArchived =
      url.searchParams.get('includeArchived') === 'true' &&
      session.actor.role === 'ministry_admin';

    const teams = session.demoPersona
      ? listDemoTeams(includeArchived)
      : await listSupabaseTeams(
          createRequestSupabaseClient(request),
          includeArchived,
        );
    return jsonSuccess(teams, z.array(teamWithPositionsSchema), { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
