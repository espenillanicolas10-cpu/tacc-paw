import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { Database } from '@paw/db';
import { getSupabasePublishableKey, getSupabaseUrl } from './config';

function requirePublicConfig(): { url: string; key: string } {
  const url = getSupabaseUrl();
  const key = getSupabasePublishableKey();
  if (!url || !key) {
    throw new Error(
      'Supabase environment variables are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY).',
    );
  }
  return { url, key };
}

function parseCookieHeader(
  cookieHeader: string | null,
): Array<{ name: string; value: string }> {
  if (!cookieHeader) return [];
  const parsed: Array<{ name: string; value: string }> = [];
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = trimmed.slice(0, eqIndex).trim();
    const rawValue = trimmed.slice(eqIndex + 1);
    let value = rawValue;
    try {
      value = decodeURIComponent(rawValue);
    } catch {
      value = rawValue;
    }
    parsed.push({ name, value });
  }
  return parsed;
}

export function hasSupabaseAuthCookieOrBearer(request: Request): boolean {
  const authHeader = request.headers.get('authorization')?.trim();
  if (authHeader && /^Bearer\s+\S+/i.test(authHeader)) {
    return true;
  }
  const cookiesList = parseCookieHeader(request.headers.get('cookie'));
  return cookiesList.some((cookie) => cookie.name.startsWith('sb-'));
}

export async function createServerSupabaseClient() {
  const { url, key } = requirePublicConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component where mutating cookies is not allowed.
          // Middleware refreshes session cookies on every request.
        }
      },
    },
  });
}

export function createRequestSupabaseClient(request: Request) {
  const { url, key } = requirePublicConfig();
  const cookieList = parseCookieHeader(request.headers.get('cookie'));
  const authHeader = request.headers.get('authorization')?.trim();

  return createServerClient<Database>(url, key, {
    global:
      authHeader && /^Bearer\s+\S+/i.test(authHeader)
        ? { headers: { Authorization: authHeader } }
        : undefined,
    cookies: {
      getAll() {
        return cookieList;
      },
      setAll() {
        // Route Handlers reading raw Request cannot directly mutate request cookies.
        // Session refresh is handled in apps/web/src/middleware.ts.
      },
    },
  });
}
