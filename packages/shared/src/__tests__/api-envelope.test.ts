import { describe, expect, it } from 'vitest';
import {
  API_ERROR_CODES,
  apiErrorResponseSchema,
  createErrorEnvelope,
  createSuccessEnvelope,
  healthResponseSchema,
  ministryRoleSchema,
  teamSlugSchema,
} from '../index';

describe('@paw/shared api-envelope & schemas', () => {
  it('builds a valid success envelope for /health', () => {
    const envelope = createSuccessEnvelope(
      {
        status: 'ok' as const,
        service: 'paw-web' as const,
        version: '0.1.0',
        mode: 'demo' as const,
        timestamp: new Date().toISOString(),
      },
      { requestId: 'req_test123' },
    );

    const parsed = healthResponseSchema.parse(envelope);
    expect(parsed.ok).toBe(true);
    expect(parsed.data.status).toBe('ok');
    expect(parsed.meta.requestId).toBe('req_test123');
  });

  it('builds a valid error envelope matching SPEC error codes', () => {
    expect(API_ERROR_CODES).toHaveLength(16);

    const err = createErrorEnvelope(
      'CONFLICT_BLOCKOUT_DATE',
      'Member is unavailable on service date.',
      'req_err456',
      [
        {
          field: 'profileId',
          code: 'BLOCKOUT_OVERLAP',
          message: 'Out of town',
        },
      ],
    );

    const parsed = apiErrorResponseSchema.parse(err);
    expect(parsed.ok).toBe(false);
    expect(parsed.error.code).toBe('CONFLICT_BLOCKOUT_DATE');
    expect(parsed.error.details).toHaveLength(1);
  });

  it('rejects unknown error codes', () => {
    const invalid = {
      ok: false,
      error: {
        code: 'UNKNOWN_CODE',
        message: 'Nope',
        requestId: 'req_bad',
      },
    };

    expect(apiErrorResponseSchema.safeParse(invalid).success).toBe(false);
  });

  it('exports core ministry enums', () => {
    expect(ministryRoleSchema.options).toEqual([
      'ministry_admin',
      'team_lead',
      'member',
    ]);
    expect(teamSlugSchema.options).toEqual(['music', 'production', 'ushering']);
  });
});
