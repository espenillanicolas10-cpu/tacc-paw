import { createPositionRequestSchema, positionSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  assertCan,
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { createDemoPosition } from '@/lib/demo/store';
import { createSupabasePosition } from '@/lib/supabase/directory';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);
    assertCan(session.actor, 'position:manage');

    const body: unknown = await request.json();
    const input = createPositionRequestSchema.parse(body);
    const created = session.demoPersona
      ? createDemoPosition(input)
      : await createSupabasePosition(
          createRequestSupabaseClient(request),
          input,
        );

    return jsonSuccess(created, positionSchema, { status: 201, requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
