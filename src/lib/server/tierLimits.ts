import { getDb } from "./supabaseAdmin";

export interface TierLimits {
  max_requests: number;
  max_images_per_album: number;
  max_albums: number;
  daily_tokens: number;
}

interface CachedLimits {
  value: TierLimits;
  at: number;
}

const CACHE_TTL_MS = 60 * 1000;
const cache = new Map<string, CachedLimits>();

const FALLBACK: Record<"free" | "pro", TierLimits> = {
  free: { max_requests: 60, max_images_per_album: 100, max_albums: 5, daily_tokens: 100 },
  pro: { max_requests: 500, max_images_per_album: 500, max_albums: 25, daily_tokens: -1 },
};

export function normalizeTier(tier: unknown): "free" | "pro" {
  return typeof tier === "string" && tier.toLowerCase() === "pro" ? "pro" : "free";
}

export function clearTierLimitsCache(): void {
  cache.clear();
}

/** Reads the tier_limits row with a short in-process cache, falling back to defaults. */
export async function resolveTierLimits(tier: unknown): Promise<TierLimits> {
  const key = normalizeTier(tier);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const db = getDb();
  if (db) {
    const { data, error } = await db
      .from("tier_limits")
      .select("*")
      .eq("tier", key)
      .maybeSingle();

    if (!error && data) {
      const row = data as Record<string, unknown>;
      const value: TierLimits = {
        max_requests: Number(row.maxRequests ?? FALLBACK[key].max_requests),
        max_images_per_album: Number(
          row.max_images_per_album ?? FALLBACK[key].max_images_per_album
        ),
        max_albums: Number(row.max_albums ?? FALLBACK[key].max_albums),
        daily_tokens: Number(row.daily_tokens ?? FALLBACK[key].daily_tokens),
      };
      cache.set(key, { value, at: Date.now() });
      return value;
    }
  }

  cache.set(key, { value: FALLBACK[key], at: Date.now() });
  return FALLBACK[key];
}

export async function resolveDailyLimit(tier: unknown): Promise<number> {
  return (await resolveTierLimits(tier)).daily_tokens;
}
