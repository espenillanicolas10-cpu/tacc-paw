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

export function resolveRequestId(request?: Request): string {
  const incoming = request?.headers.get('x-request-id')?.trim();
  if (incoming && incoming.length <= 64) {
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
  const validated = schema.parse(data);
  const body = createSuccessEnvelope(validated, {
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
