import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const DEFAULT_SUPABASE_URL = "https://dlluecqryxxtwhdptsdu.supabase.co";

let cached: SupabaseClient | null | undefined;

/**
 * Server-only Supabase client for the API routes.
 *
 * Uses the service-role key so the handlers can read/write the Postgres tables
 * (users, payments, tier_limits, ...). Returns `null` when no service-role key is
 * configured so routes can return graceful "database unavailable" responses.
 */
export function getDb(): SupabaseClient | null {
  if (cached !== undefined) return cached;

  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    DEFAULT_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceRoleKey) {
    console.warn(
      "[api] SUPABASE_SERVICE_ROLE_KEY is not set; database-backed endpoints will use offline fallbacks."
    );
    cached = null;
    return cached;
  }

  cached = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

/** ISO timestamp helper used by every table write (the schema's updated_at columns). */
export function nowIso(): string {
  return new Date().toISOString();
}
