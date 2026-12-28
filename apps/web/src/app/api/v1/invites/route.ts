import { z } from 'zod';
import { createInviteRequestSchema, inviteSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import { enforceRateLimit } from '@/lib/api/rate-limit';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { createDemoInvite, listDemoInvites } from '@/lib/demo/store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'invite:manage');

    const invites = listDemoInvites();
    return jsonSuccess(invites, z.array(inviteSchema), { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'invite:manage');
    enforceRateLimit(`invite-create:${session.actor.id}`, {
      limit: 20,
      windowMs: 60_000,
    });

    const body: unknown = await request.json();
    const input = createInviteRequestSchema.parse(body);
    const created = createDemoInvite(session.actor.id, input);

    return jsonSuccess(created, inviteSchema, { status: 201, requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
