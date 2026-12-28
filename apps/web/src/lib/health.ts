import { healthDataSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';
import { isDemoModeEnabled } from '@/lib/auth/session';

export async function handleHealthGet(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  const mode = isDemoModeEnabled() ? 'demo' : 'supabase';

  return jsonSuccess(
    {
      status: 'ok' as const,
      service: 'paw-web' as const,
      version: '0.1.0',
      mode,
      timestamp: new Date().toISOString(),
    },
    healthDataSchema,
    { requestId },
  );
}
