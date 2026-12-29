import { z } from 'zod';
import {
  createTemplateRequestSchema,
  serviceTemplateSchema,
} from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { createDemoTemplate, listDemoTemplates } from '@/lib/demo/run-of-show';
import {
  createSupabaseTemplate,
  listSupabaseTemplates,
} from '@/lib/supabase/run-of-show';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const items = session.demoPersona
      ? listDemoTemplates()
      : await listSupabaseTemplates(createRequestSupabaseClient(request));
    return jsonSuccess(items, z.array(serviceTemplateSchema), { requestId });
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
    const input = createTemplateRequestSchema.parse(body);
    const created = session.demoPersona
      ? createDemoTemplate(session.actor, input)
      : await createSupabaseTemplate(
          createRequestSupabaseClient(request),
          session.actor,
          input,
        );

    return jsonSuccess(created, serviceTemplateSchema, {
      status: 201,
      requestId,
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
