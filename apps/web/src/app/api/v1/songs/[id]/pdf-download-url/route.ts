import { pdfDownloadUrlDataSchema } from '@paw/shared';
import { parseUuidParam } from '@/lib/api/params';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import {
  handleRouteError,
  requireActiveStatus,
  requireAuthAsync,
} from '@/lib/auth/session';
import { getDemoPdfDownloadUrl } from '@/lib/demo/songs';
import { createRequestSupabaseClient } from '@/lib/supabase/server';
import { getSupabasePdfDownloadUrl } from '@/lib/supabase/songs';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const session = await requireAuthAsync(request);
    requireActiveStatus(session.actor);

    const { id } = await context.params;
    const songId = parseUuidParam(id);
    const data = session.demoPersona
      ? getDemoPdfDownloadUrl(songId)
      : await getSupabasePdfDownloadUrl(
          createRequestSupabaseClient(request),
          songId,
        );

    return jsonSuccess(data, pdfDownloadUrlDataSchema, { requestId });
  } catch (error) {
    return handleRouteError(error, requestId);
  }
}
