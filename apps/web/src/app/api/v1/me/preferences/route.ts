import type { Database } from '@paw/db';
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
  requireAuthAsync,
} from '@/lib/auth/session';
import { updateDemoPreferences } from '@/lib/demo/store';
import { mapProfileRowToProfile } from '@/lib/supabase/mappers';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'me:update', { ownerId: session.actor.id });

    const body: unknown = await request.json();
    const input = updatePreferencesRequestSchema.parse(body);

    if (session.demoPersona) {
      const updated = updateDemoPreferences(session.demoPersona, input);
      return jsonSuccess(updated, profileSchema, { requestId });
    }

    const updatePayload: Database['public']['Tables']['profiles']['Update'] = {};
    if (input.preferredTheme !== undefined) {
      updatePayload.preferred_theme = input.preferredTheme;
    }
    if (input.emailAlerts !== undefined) {
      updatePayload.email_alerts = input.emailAlerts;
    }
    if (input.pushAlerts !== undefined) {
      updatePayload.push_alerts = input.pushAlerts;
    }
    if (input.phone !== undefined) {
      updatePayload.phone = input.phone;
    }

    const supabase = createRequestSupabaseClient(request);
    const { data, error } = await supabase
      .from('profiles')
      .update(updatePayload)
      .eq('id', session.actor.id)
      .select('*')
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        throw new ApiHttpError(404, 'NOT_FOUND', 'Profile not found.');
      }
      throw new ApiHttpError(
        500,
        'INTERNAL_ERROR',
        'Failed to update account preferences.',
      );
    }

    return jsonSuccess(mapProfileRowToProfile(data), profileSchema, {
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
