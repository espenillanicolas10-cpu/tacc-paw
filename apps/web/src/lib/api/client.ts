import type { z } from 'zod';
import {
  apiErrorResponseSchema,
  type ApiErrorCode,
  type ApiErrorDetail,
  type ApiMeta,
} from '@paw/shared';

export type ApiClientResult<T> =
  | { ok: true; status: number; data: T; meta?: ApiMeta }
  | {
      ok: false;
      status: number;
      code: ApiErrorCode | 'NETWORK_ERROR' | 'SCHEMA_ERROR';
      message: string;
      details?: ApiErrorDetail[];
      requestId?: string;
      networkError: boolean;
    };

export async function apiFetch<T>(
  url: string,
  responseSchema: z.ZodType<{ ok: true; data: T; meta?: ApiMeta }>,
  init?: RequestInit,
): Promise<ApiClientResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      cache: 'no-store',
      ...init,
    });
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Check your connection and try again.',
      networkError: true,
    };
  }

  let json: unknown = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }

  if (!response.ok) {
    const parsedErr = apiErrorResponseSchema.safeParse(json);
    if (parsedErr.success) {
      return {
        ok: false,
        status: response.status,
        code: parsedErr.data.error.code,
        message: parsedErr.data.error.message,
        details: parsedErr.data.error.details,
        requestId: parsedErr.data.error.requestId,
        networkError: false,
      };
    }
    return {
      ok: false,
      status: response.status,
      code: response.status === 401 ? 'UNAUTHENTICATED' : 'INTERNAL_ERROR',
      message: `Request failed (HTTP ${response.status}).`,
      networkError: false,
    };
  }

  const parsed = responseSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      status: response.status,
      code: 'SCHEMA_ERROR',
      message: 'Received an unexpected response format from the server.',
      networkError: false,
    };
  }

  return {
    ok: true,
    status: response.status,
    data: parsed.data.data,
    meta: parsed.data.meta,
  };
}
