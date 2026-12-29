import {
  archivePositionDataSchema,
  positionSchema,
  updatePositionRequestSchema,
} from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { archiveDemoPosition, updateDemoPosition } from '@/lib/demo/store';
import {
  archiveSupabasePosition,
  updateSupabasePosition,
} from '@/lib/supabase/directory';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'position:manage');

    const { id } = await context.params;
    const positionId = parseUuidParam(id);
    const body: unknown = await request.json();
    const input = updatePositionRequestSchema.parse(body);
    const updated = session.demoPersona
      ? updateDemoPosition(positionId, input)
      : await updateSupabasePosition(
          createRequestSupabaseClient(request),
          positionId,
          input,
        );

    return jsonSuccess(updated, positionSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'position:manage');

    const { id } = await context.params;
    const positionId = parseUuidParam(id);
    const archived = session.demoPersona
      ? archiveDemoPosition(positionId)
      : await archiveSupabasePosition(
          createRequestSupabaseClient(request),
          positionId,
        );

    return jsonSuccess(archived, archivePositionDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
