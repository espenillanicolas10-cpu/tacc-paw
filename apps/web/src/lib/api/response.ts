import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import type { z } from 'zod';
import {
  createErrorEnvelope,
  createSuccessEnvelope,
  type ApiErrorCode,
  type ApiErrorDetail,
  type ApiMeta,
} from '@paw/shared';
import { ApiHttpError } from './errors';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

export function resolveRequestId(request?: Request): string {
  const incoming = request?.headers.get('x-request-id')?.trim();
  if (incoming && REQUEST_ID_PATTERN.test(incoming)) {
    return incoming;
  }
  return `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function jsonSuccess<T>(
  data: T,
  schema: z.ZodType<T>,
  init?: {
    status?: number;
    requestId?: string;
    meta?: Omit<ApiMeta, 'requestId'>;
  },
) {
  const requestId = init?.requestId ?? resolveRequestId();
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'response_schema_mismatch',
        requestId,
        issues: parsed.error.issues,
      }),
    );
    throw new ApiHttpError(
      500,
      'INTERNAL_ERROR',
      'Internal response serialization error.',
    );
  }
  const body = createSuccessEnvelope(parsed.data, {
    ...init?.meta,
    requestId,
  });

  return NextResponse.json(body, {
    status: init?.status ?? 200,
    headers: {
      'x-request-id': requestId,
    },
  });
}

export function jsonError(
  code: ApiErrorCode,
  message: string,
  status: number,
  init?: {
    requestId?: string;
    details?: ApiErrorDetail[];
  },
) {
  const requestId = init?.requestId ?? resolveRequestId();
  const body = createErrorEnvelope(code, message, requestId, init?.details);

  return NextResponse.json(body, {
    status,
    headers: {
      'x-request-id': requestId,
    },
  });
}
