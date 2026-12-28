import { healthDataSchema } from '@paw/shared';
import { jsonSuccess, resolveRequestId } from '@/lib/api/response';

export async function handleHealthGet(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  const mode =
    process.env.NEXT_PUBLIC_DEMO_MODE === 'false' ? 'supabase' : 'demo';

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
