import {
  deleteResourceDataSchema,
  runOfShowItemSchema,
  updateRunOfShowItemRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import {
  deleteDemoRunOfShowItem,
  updateDemoRunOfShowItem,
} from '@/lib/demo/run-of-show';
import {
  deleteSupabaseRunOfShowItem,
  updateSupabaseRunOfShowItem,
} from '@/lib/supabase/run-of-show';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ itemId: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { itemId } = await context.params;
    const validItemId = parseUuidParam(itemId, 'itemId');
    const body: unknown = await request.json();
    const input = updateRunOfShowItemRequestSchema.parse(body);
    const updated = session.demoPersona
      ? updateDemoRunOfShowItem(validItemId, session.actor, input)
      : await updateSupabaseRunOfShowItem(
          createRequestSupabaseClient(request),
          validItemId,
          session.actor,
          input,
        );

    return jsonSuccess(updated, runOfShowItemSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ itemId: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { itemId } = await context.params;
    const validItemId = parseUuidParam(itemId, 'itemId');
    const deleted = session.demoPersona
      ? deleteDemoRunOfShowItem(validItemId, session.actor)
      : await deleteSupabaseRunOfShowItem(
          createRequestSupabaseClient(request),
          validItemId,
          session.actor,
        );

    return jsonSuccess(deleted, deleteResourceDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
