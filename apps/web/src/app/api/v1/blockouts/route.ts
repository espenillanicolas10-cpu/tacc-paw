import { z } from 'zod';
import {
  blockoutDateSchema,
  blockoutsQuerySchema,
  createBlockoutRequestSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { createDemoBlockout, listDemoBlockouts } from '@/lib/demo/scheduling';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = blockoutsQuerySchema.parse({
      profileId: url.searchParams.get('profileId') ?? undefined,
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
    });

    const items = listDemoBlockouts(session.actor, query);
    return jsonSuccess(items, z.array(blockoutDateSchema), { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'blockout:create', { ownerId: session.actor.id });

    const body: unknown = await request.json();
    const input = createBlockoutRequestSchema.parse(body);
    const created = createDemoBlockout(session.actor, input);

    return jsonSuccess(created, blockoutDateSchema, { status: 201, requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
