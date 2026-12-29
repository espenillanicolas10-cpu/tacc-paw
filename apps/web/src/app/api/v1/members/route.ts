import { membersListDataSchema, membersQuerySchema } from '@paw/shared';
import { parseOptionalPositiveIntParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  ApiHttpError,
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { listDemoMembers } from '@/lib/demo/store';
import { listSupabaseMembers } from '@/lib/supabase/directory';
import { createRequestSupabaseClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const url = new URL(request.url);
    const query = membersQuerySchema.parse({
      status: url.searchParams.get('status') ?? undefined,
      teamId: url.searchParams.get('teamId') ?? undefined,
      positionId: url.searchParams.get('positionId') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
      page: parseOptionalPositiveIntParam(url.searchParams.get('page')),
      pageSize: parseOptionalPositiveIntParam(url.searchParams.get('pageSize')),
    });

    const isAdmin = session.actor.role === 'ministry_admin';
    if (!isAdmin && query.status && query.status !== 'active') {
      throw new ApiHttpError(
        403,
        'FORBIDDEN_ROLE',
        'Only Ministry Admins can view pending or suspended accounts.',
      );
    }

    const viewer = {
      id: session.actor.id,
      canViewPhones: session.actor.role !== 'member',
    };
    const result = session.demoPersona
      ? listDemoMembers(query, isAdmin, viewer)
      : await listSupabaseMembers(
          createRequestSupabaseClient(request),
          query,
          isAdmin,
          viewer,
        );
    return jsonSuccess(result, membersListDataSchema, {
      requestId,
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: result.total,
      },
    });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
