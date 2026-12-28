import {
  peerRespondSwapRequestSchema,
  swapRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import { peerRespondDemoSwap } from '@/lib/demo/swaps';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const swapId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = peerRespondSwapRequestSchema.parse(body);
    const updated = peerRespondDemoSwap(swapId, session.actor, input);

    return jsonSuccess(updated, swapRequestSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
