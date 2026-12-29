import {
  acceptInviteRequestSchema,
  invitePreviewSchema,
  memberDirectoryItemSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import { enforceRateLimit, getClientIpKey } from '@/lib/api/rate-limit';
import {
  ApiHttpError,
  handleRouteError,
  isDemoModeEnabled,
  requireAuthAsync,
} from '@/lib/auth/session';
import { acceptDemoInvite, previewDemoInvite } from '@/lib/demo/store';
import {
  acceptSupabaseInvite,
  previewSupabaseInvite,
} from '@/lib/supabase/directory';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    enforceRateLimit(`invite-preview:${getClientIpKey(request)}`, {
      limit: 20,
      windowMs: 60_000,
    });
    const url = new URL(request.url);
    const token = url.searchParams.get('token')?.trim();
    if (!token || token.length < 6) {
      throw new ApiHttpError(
        400,
        'VALIDATION_ERROR',
        'A valid invite token query parameter is required.',
      );
    }

    const preview = isDemoModeEnabled()
      ? previewDemoInvite(token)
      : await previewSupabaseInvite(token);
    return jsonSuccess(preview, invitePreviewSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    enforceRateLimit(`invite-accept:${session.actor.id}`, {
      limit: 10,
      windowMs: 60_000,
    });
    if (session.actor.status === 'suspended') {
      throw new ApiHttpError(
        403,
        'ACCOUNT_SUSPENDED',
        'Suspended accounts cannot redeem invites.',
      );
    }

    const body: unknown = await request.json();
    const input = acceptInviteRequestSchema.parse(body);
    const updated = session.demoPersona
      ? acceptDemoInvite(input.token, session.actor.id)
      : await acceptSupabaseInvite(input.token, session.actor.id);

    return jsonSuccess(updated, memberDirectoryItemSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
