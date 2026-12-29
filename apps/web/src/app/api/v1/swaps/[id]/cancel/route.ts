import { swapRequestSchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { cancelDemoSwap } from '@/lib/demo/swaps';
import { createRequestSupabaseClient } from '@/lib/supabase/server';
import { cancelSupabaseSwap } from '@/lib/supabase/swaps';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const swapId = parseUuidParam(id);
    const updated = session.demoPersona
      ? cancelDemoSwap(swapId, session.actor)
      : await cancelSupabaseSwap(
          createRequestSupabaseClient(request),
          swapId,
          session.actor,
        );

    return jsonSuccess(updated, swapRequestSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
