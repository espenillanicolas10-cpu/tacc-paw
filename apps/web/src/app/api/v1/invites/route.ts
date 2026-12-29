import { z } from 'zod';
import { createInviteRequestSchema, inviteSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import { enforceRateLimit } from '@/lib/api/rate-limit';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { createDemoInvite, listDemoInvites } from '@/lib/demo/store';
import {
  createSupabaseInvite,
  listSupabaseInvites,
} from '@/lib/supabase/directory';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'invite:manage');

    const invites = session.demoPersona
      ? listDemoInvites()
      : await listSupabaseInvites(createRequestSupabaseClient(request));
    return jsonSuccess(invites, z.array(inviteSchema), { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'invite:manage');
    enforceRateLimit(`invite-create:${session.actor.id}`, {
      limit: 20,
      windowMs: 60_000,
    });

    const body: unknown = await request.json();
    const input = createInviteRequestSchema.parse(body);
    const created = session.demoPersona
      ? createDemoInvite(session.actor.id, input)
      : await createSupabaseInvite(
          createRequestSupabaseClient(request),
          session.actor.id,
          input,
        );

    return jsonSuccess(created, inviteSchema, { status: 201, requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
