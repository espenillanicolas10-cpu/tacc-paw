import {
  profileSchema,
  updatePreferencesRequestSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  ApiHttpError,
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { updateDemoPreferences } from '@/lib/demo/store';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'me:update', { ownerId: session.actor.id });

    const body: unknown = await request.json();
    const input = updatePreferencesRequestSchema.parse(body);

    if (!session.demoPersona) {
      throw new ApiHttpError(
        500,
        'INTERNAL_ERROR',
        'Live Supabase preference persistence is not configured yet.',
      );
    }

    const updated = updateDemoPreferences(session.demoPersona, input);
    return jsonSuccess(updated, profileSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
