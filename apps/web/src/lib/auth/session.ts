import { ZodError } from 'zod';
import {
  can,
  demoPersonaSchema,
  getPermissionDenialCode,
  type ApiErrorCode,
  type ApiErrorDetail,
  type DemoPersona,
  type MeData,
  type RbacAction,
  type RbacActor,
  type RbacResource,
} from '@paw/shared';
import { jsonError } from '@/lib/api/response';
import { getDemoPersonaMe } from '@/lib/demo/store';

export const DEMO_PERSONA_COOKIE = 'paw_demo_persona';
export const DEMO_PERSONA_HEADER = 'x-paw-demo-persona';

export interface ResolvedSession {
  actor: RbacActor;
  me: MeData;
  demoPersona?: DemoPersona;
}

export class ApiHttpError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details?: ApiErrorDetail[];

  constructor(
    status: number,
    code: ApiErrorCode,
    message: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function readCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (rawKey === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

export function isDemoModeEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE !== 'false';
}

export function resolveSession(request: Request): ResolvedSession | null {
  if (!isDemoModeEnabled()) {
    // Live Supabase SSR auth client connects here once env credentials are set.
    return null;
  }

  const headerValue = request.headers.get(DEMO_PERSONA_HEADER)?.trim();
  const cookieValue = readCookie(
    request.headers.get('cookie'),
    DEMO_PERSONA_COOKIE,
  )?.trim();

  const rawPersona = headerValue || cookieValue;
  if (rawPersona === 'anonymous') {
    return null;
  }

  let persona: DemoPersona = 'admin';
  if (rawPersona) {
    const parsed = demoPersonaSchema.safeParse(rawPersona);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        'VALIDATION_ERROR',
        `Invalid demo persona "${rawPersona}".`,
        [
          {
            field: DEMO_PERSONA_HEADER,
            code: 'INVALID_PERSONA',
            message:
              'Expected one of: admin, music_lead, production_lead, ushering_lead, member, pending, anonymous.',
          },
        ],
      );
    }
    persona = parsed.data;
  }

  const me = getDemoPersonaMe(persona);
  const actor: RbacActor = {
    id: me.profile.id,
    role: me.profile.role,
    status: me.profile.status,
    ledTeamIds: me.ledTeamIds,
    ledTeamSlugs: me.ledTeamSlugs,
  };

  return { actor, me, demoPersona: persona };
}

export function requireAuth(request: Request): ResolvedSession {
  const session = resolveSession(request);
  if (!session) {
    throw new ApiHttpError(
      401,
      'UNAUTHENTICATED',
      'Authentication required. Please sign in to continue.',
    );
  }
  return session;
}

export function requireActiveStatus(actor: RbacActor): void {
  if (actor.status === 'pending_approval') {
    throw new ApiHttpError(
      403,
      'ACCOUNT_PENDING_APPROVAL',
      'Your account is awaiting Ministry Admin approval.',
    );
  }
  if (actor.status === 'suspended') {
    throw new ApiHttpError(
      403,
      'ACCOUNT_SUSPENDED',
      'Your account has been suspended. Contact a Ministry Admin.',
    );
  }
}

export function assertCan(
  actor: RbacActor,
  action: RbacAction,
  resource?: RbacResource,
): void {
  if (!can(actor, action, resource)) {
    const code = getPermissionDenialCode(actor, action, resource);
    throw new ApiHttpError(
      403,
      code,
      `You do not have permission to perform "${action}".`,
    );
  }
}

export function handleRouteError(error: unknown, requestId: string) {
  if (error instanceof ApiHttpError) {
    return jsonError(error.code, error.message, error.status, {
      requestId,
      details: error.details,
    });
  }

  if (error instanceof ZodError) {
    return jsonError(
      'VALIDATION_ERROR',
      'Request validation failed.',
      400,
      {
        requestId,
        details: error.issues.map((issue) => ({
          field: issue.path.join('.') || undefined,
          code: issue.code,
          message: issue.message,
        })),
      },
    );
  }

  if (error instanceof SyntaxError) {
    return jsonError('VALIDATION_ERROR', 'Malformed JSON body.', 400, {
      requestId,
    });
  }

  return jsonError(
    'INTERNAL_ERROR',
    'An unexpected server error occurred.',
    500,
    { requestId },
  );
}
