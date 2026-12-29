import { z } from 'zod';
import {
  createSwapRequestSchema,
  swapRequestSchema,
  swapsQuerySchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { createDemoSwap, listDemoSwaps } from '@/lib/demo/swaps';
import { createRequestSupabaseClient } from '@/lib/supabase/server';
import { createSupabaseSwap, listSupabaseSwaps } from '@/lib/supabase/swaps';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = swapsQuerySchema.parse({
      scope: url.searchParams.get('scope') ?? undefined,
      status: url.searchParams.get('status') ?? undefined,
    });

    const items = session.demoPersona
      ? listDemoSwaps(session.actor, query)
      : await listSupabaseSwaps(
          createRequestSupabaseClient(request),
          session.actor,
          query,
        );
    return jsonSuccess(items, z.array(swapRequestSchema), { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const body: unknown = await request.json();
    const input = createSwapRequestSchema.parse(body);
    const created = session.demoPersona
      ? createDemoSwap(session.actor, input)
      : await createSupabaseSwap(
          createRequestSupabaseClient(request),
          session.actor,
          input,
        );

    return jsonSuccess(created, swapRequestSchema, { status: 201, requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
