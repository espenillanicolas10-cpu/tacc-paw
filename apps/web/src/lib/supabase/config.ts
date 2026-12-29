export function getSupabaseUrl(): string | null {
  const value = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  return value ? value : null;
}

export function getSupabasePublishableKey(): string | null {
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (publishable) return publishable;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return anon ? anon : null;
}

export function getSupabaseServiceRoleKey(): string | null {
  const value = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return value ? value : null;
}

export function hasSupabaseConfig(): boolean {
  return Boolean(getSupabaseUrl() && getSupabasePublishableKey());
}

export function isDemoModeClientEnabled(): boolean {
  if (process.env.NEXT_PUBLIC_DEMO_MODE === 'false') {
    return false;
  }
  if (process.env.NEXT_PUBLIC_DEMO_MODE === 'true') {
    return true;
  }
  return process.env.NODE_ENV !== 'production';
}
