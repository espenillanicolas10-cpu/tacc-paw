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
  requireAuthAsync,
} from '@/lib/auth/session';
import {
  assertCanPublishOrCancelService,
  createDemoService,
  listDemoServices,
} from '@/lib/demo/scheduling';
import {
  assertCanPublishOrCancelSupabaseService,
  createSupabaseService,
  listSupabaseServices,
} from '@/lib/supabase/scheduling';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = servicesQuerySchema.parse({
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
      status: url.searchParams.get('status') ?? undefined,
    });

    const services = session.demoPersona
      ? listDemoServices(session.actor, query)
      : await listSupabaseServices(
          createRequestSupabaseClient(request),
          session.actor,
          query,
        );
    return jsonSuccess(services, z.array(serviceSummarySchema), { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'service:create');

    const body: unknown = await request.json();
    const input = createServiceRequestSchema.parse(body);

    if (session.demoPersona) {
      if (input.status === 'published') {
        assertCanPublishOrCancelService(session.actor, null, 'published');
      }
      const created = createDemoService(session.actor.id, input);
      return jsonSuccess(created, serviceSummarySchema, {
        status: 201,
        requestId,
      });
    }

    const supabase = createRequestSupabaseClient(request);
    if (input.status === 'published') {
      await assertCanPublishOrCancelSupabaseService(
        supabase,
        session.actor,
        null,
        'published',
      );
    }
    const created = await createSupabaseService(supabase, session.actor, input);
    return jsonSuccess(created, serviceSummarySchema, {
      status: 201,
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
