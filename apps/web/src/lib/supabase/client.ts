import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@paw/db';
import { getSupabasePublishableKey, getSupabaseUrl } from './config';

let browserClient: ReturnType<typeof createBrowserClient<Database>> | null =
  null;

export function createBrowserSupabaseClient() {
  if (browserClient) return browserClient;

  const url = getSupabaseUrl();
  const key = getSupabasePublishableKey();
  if (!url || !key) {
    throw new Error(
      'Supabase environment variables are missing. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY).',
    );
  }

  browserClient = createBrowserClient<Database>(url, key);
  return browserClient;
}
