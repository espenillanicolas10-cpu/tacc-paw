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
  requireAuthAsync,
} from '@/lib/auth/session';
import { createDemoBlockout, listDemoBlockouts } from '@/lib/demo/scheduling';
import {
  createSupabaseBlockout,
  listSupabaseBlockouts,
} from '@/lib/supabase/scheduling';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = blockoutsQuerySchema.parse({
      profileId: url.searchParams.get('profileId') ?? undefined,
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
    });

    const items = session.demoPersona
      ? listDemoBlockouts(session.actor, query)
      : await listSupabaseBlockouts(
          createRequestSupabaseClient(request),
          session.actor,
          query,
        );
    return jsonSuccess(items, z.array(blockoutDateSchema), { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'blockout:create', { ownerId: session.actor.id });

    const body: unknown = await request.json();
    const input = createBlockoutRequestSchema.parse(body);
    const created = session.demoPersona
      ? createDemoBlockout(session.actor, input)
      : await createSupabaseBlockout(
          createRequestSupabaseClient(request),
          session.actor,
          input,
        );

    return jsonSuccess(created, blockoutDateSchema, { status: 201, requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
