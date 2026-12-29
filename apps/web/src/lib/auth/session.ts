import { ZodError } from 'zod';
import {
  can,
  demoPersonaSchema,
  getPermissionDenialCode,
  type DemoPersona,
  type MeData,
  type RbacAction,
  type RbacActor,
  type RbacResource,
} from '@paw/shared';
import { ApiHttpError } from '@/lib/api/errors';
import { jsonError } from '@/lib/api/response';
import { getDemoPersonaMe } from '@/lib/demo/store';
import {
  hasSupabaseConfig,
  isDemoModeClientEnabled,
} from '@/lib/supabase/config';
import { loadSupabaseMe } from '@/lib/supabase/mappers';
import {
  createRequestSupabaseClient,
  hasSupabaseAuthCookieOrBearer,
} from '@/lib/supabase/server';

export { ApiHttpError };

export const DEMO_PERSONA_COOKIE = 'paw_demo_persona';
export const DEMO_PERSONA_HEADER = 'x-paw-demo-persona';

export interface ResolvedSession {
  actor: RbacActor;
  me: MeData;
  demoPersona?: DemoPersona;
}

function readCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (rawKey === name) {
      const rawValue = rest.join('=');
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

export function isDemoModeEnabled(): boolean {
  return isDemoModeClientEnabled();
}

export function resolveSession(request: Request): ResolvedSession | null {
  if (!isDemoModeEnabled()) {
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

  if (!rawPersona && process.env.NODE_ENV === 'production') {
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

export async function resolveSessionAsync(
  request: Request,
): Promise<ResolvedSession | null> {
  if (isDemoModeEnabled()) {
    return resolveSession(request);
  }

  if (!hasSupabaseConfig() || !hasSupabaseAuthCookieOrBearer(request)) {
    return null;
  }

  const supabase = createRequestSupabaseClient(request);
  let userId: string | null = null;

  try {
    const { data, error } = await supabase.auth.getClaims();
    if (!error && typeof data?.claims?.sub === 'string' && data.claims.sub) {
      userId = data.claims.sub;
    }
  } catch {
    userId = null;
  }

  if (!userId) {
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user?.id) {
      return null;
    }
    userId = userData.user.id;
  }

  const me = await loadSupabaseMe(supabase, userId);
  if (!me) {
    return null;
  }

  const actor: RbacActor = {
    id: me.profile.id,
    role: me.profile.role,
    status: me.profile.status,
    ledTeamIds: me.ledTeamIds,
    ledTeamSlugs: me.ledTeamSlugs,
  };

  return { actor, me };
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

export async function requireAuthAsync(
  request: Request,
): Promise<ResolvedSession> {
  const session = await resolveSessionAsync(request);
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
    return jsonError('VALIDATION_ERROR', 'Request validation failed.', 400, {
      requestId,
      details: error.issues.map((issue) => ({
        field: issue.path.join('.') || undefined,
        code: issue.code,
        message: issue.message,
      })),
    });
  }

  if (error instanceof SyntaxError) {
    return jsonError('VALIDATION_ERROR', 'Malformed JSON body.', 400, {
      requestId,
    });
  }

  const errInfo =
    error instanceof Error
      ? { name: error.name, message: error.message }
      : { name: 'UnknownError', message: String(error) };
  console.error(
    JSON.stringify({
      level: 'error',
      event: 'unhandled_route_error',
      requestId,
      ...errInfo,
    }),
  );

  return jsonError(
    'INTERNAL_ERROR',
    'An unexpected server error occurred.',
    500,
    { requestId },
  );
}
