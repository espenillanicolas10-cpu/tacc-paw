import { z } from 'zod';
import {
  createServiceRequestSchema,
  servicesQuerySchema,
  serviceSummarySchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuth,
} from '@/lib/auth/session';
import {
  assertCanPublishOrCancelService,
  createDemoService,
  listDemoServices,
} from '@/lib/demo/scheduling';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = servicesQuerySchema.parse({
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
      status: url.searchParams.get('status') ?? undefined,
    });

    const services = listDemoServices(session.actor, query);
    return jsonSuccess(services, z.array(serviceSummarySchema), { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = requireAuth(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'service:create');

    const body: unknown = await request.json();
    const input = createServiceRequestSchema.parse(body);
    if (input.status === 'published') {
      assertCanPublishOrCancelService(session.actor, null, 'published');
    }
    const created = createDemoService(session.actor.id, input);

    return jsonSuccess(created, serviceSummarySchema, {
      status: 201,
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
