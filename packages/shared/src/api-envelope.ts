import { z } from 'zod';

export const API_ERROR_CODES = [
  'VALIDATION_ERROR',
  'UNAUTHENTICATED',
  'ACCOUNT_PENDING_APPROVAL',
  'ACCOUNT_SUSPENDED',
  'FORBIDDEN_ROLE',
  'FORBIDDEN_TEAM_SCOPE',
  'NOT_FOUND',
  'CONFLICT_DOUBLE_BOOKED',
  'CONFLICT_BLOCKOUT_DATE',
  'CONFLICT_DUPLICATE',
  'CONFLICT_ACTIVE_SWAP',
  'INVALID_STATE_TRANSITION',
  'INVALID_CHORDPRO',
  'INVALID_MEDIA_URL',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;

export const apiErrorCodeSchema = z.enum(API_ERROR_CODES);
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

export const apiMetaSchema = z.object({
  requestId: z.string().min(1),
  page: z.number().int().positive().optional(),
  pageSize: z.number().int().positive().optional(),
  total: z.number().int().nonnegative().optional(),
});
export type ApiMeta = z.infer<typeof apiMetaSchema>;

export const apiErrorDetailSchema = z.object({
  field: z.string().optional(),
  code: z.string().optional(),
  message: z.string().min(1),
  context: z.record(z.unknown()).optional(),
});
export type ApiErrorDetail = z.infer<typeof apiErrorDetailSchema>;

export const apiErrorResponseSchema = z.object({
  ok: z.literal(false),
  error: z.object({
    code: apiErrorCodeSchema,
    message: z.string().min(1),
    details: z.array(apiErrorDetailSchema).optional(),
    requestId: z.string().min(1),
  }),
});
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;

export function apiSuccessSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    ok: z.literal(true),
    data: dataSchema,
    meta: apiMetaSchema,
  });
}

export interface ApiSuccess<T> {
  ok: true;
  data: T;
  meta: ApiMeta;
}

export function createSuccessEnvelope<T>(
  data: T,
  meta: ApiMeta,
): ApiSuccess<T> {
  return {
    ok: true,
    data,
    meta,
  };
}

export function createErrorEnvelope(
  code: ApiErrorCode,
  message: string,
  requestId: string,
  details?: ApiErrorDetail[],
): ApiErrorResponse {
  return {
    ok: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
      requestId,
    },
  };
}
