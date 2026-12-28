import { z } from 'zod';
import { ApiHttpError } from './errors';

const uuidSchema = z.string().uuid();

export function parseUuidParam(value: string, paramName = 'id'): string {
  const parsed = uuidSchema.safeParse(value);
  if (!parsed.success) {
    throw new ApiHttpError(
      400,
      'VALIDATION_ERROR',
      `Invalid UUID for parameter "${paramName}".`,
      [
        {
          field: paramName,
          code: 'INVALID_UUID',
          message: 'Expected a valid UUID.',
        },
      ],
    );
  }
  return parsed.data;
}

export function parseOptionalPositiveIntParam(
  raw: string | null,
): number | undefined {
  if (raw === null || raw.trim() === '') {
    return undefined;
  }
  return Number(raw);
}
