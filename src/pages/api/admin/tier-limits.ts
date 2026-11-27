import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin, toMs } from "@/lib/server/auth";
import { getDb, nowIso } from "@/lib/server/supabaseAdmin";
import { clearTierLimitsCache, normalizeTier } from "@/lib/server/tierLimits";

interface UpdateTierLimitsBody {
  tier?: string;
  max_requests?: number;
  max_images_per_album?: number;
  max_albums?: number;
  daily_tokens?: number;
}

interface TierLimitRow {
  tier: string;
  maxRequests: number;
  max_images_per_album: number;
  max_albums: number;
  daily_tokens: number;
  updated_at: string | null;
}

function serialize(row: TierLimitRow) {
  return {
    tier: row.tier,
    max_requests: Number(row.maxRequests ?? 0),
    max_images_per_album: Number(row.max_images_per_album ?? 0),
    max_albums: Number(row.max_albums ?? 0),
    daily_tokens: Number(row.daily_tokens ?? 0),
    updated_at: toMs(row.updated_at) ?? 0,
  };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireAdmin(req);
  if (!admin.ok) {
    return res.status(admin.status).json({ error: admin.error });
  }

  const db = getDb();

  if (req.method === "GET") {
    if (!db) return res.status(200).json({ tiers: [] });

    const { data, error } = await db
      .from("tier_limits")
      .select("*")
      .order("tier", { ascending: true });

    if (error) {
      return res.status(500).json({ error: `Database error: ${error.message}` });
    }

    return res
      .status(200)
      .json({ tiers: ((data || []) as TierLimitRow[]).map(serialize) });
  }

  if (req.method === "POST") {
    const body = (req.body || {}) as UpdateTierLimitsBody;
    const requestedTier = (body.tier || "").trim().toLowerCase();
    const maxRequests = Number(body.max_requests);
    const maxImages = Number(body.max_images_per_album);
    const maxAlbums = Number(body.max_albums);
    const dailyTokens = Number(body.daily_tokens ?? 100);

    if (requestedTier !== "free" && requestedTier !== "pro") {
      return res.status(400).json({ error: "Invalid tier. Must be 'free' or 'pro'" });
    }
    if (
      !Number.isFinite(maxRequests) ||
      !Number.isFinite(maxImages) ||
      !Number.isFinite(maxAlbums) ||
      maxRequests < 1 ||
      maxImages < 1 ||
      maxAlbums < 1
    ) {
      return res.status(400).json({ error: "All limits must be at least 1" });
    }
    if (!Number.isFinite(dailyTokens) || dailyTokens < -1) {
      return res.status(400).json({
        error: "Daily tokens must be -1 (unlimited) or 0 or greater",
      });
    }

    if (!db) {
      return res.status(503).json({ error: "Database unavailable" });
    }

    const tier = normalizeTier(requestedTier);
    const now = nowIso();

    const { data, error } = await db
      .from("tier_limits")
      .upsert(
        {
          tier,
          maxRequests,
          max_images_per_album: maxImages,
          max_albums: maxAlbums,
          daily_tokens: dailyTokens,
          updated_at: now,
        },
        { onConflict: "tier" }
      )
      .select("*")
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: `Database error: ${error.message}` });
    }

    clearTierLimitsCache();

    return res.status(200).json(
      serialize(
        (data as TierLimitRow) || {
          tier,
          maxRequests,
          max_images_per_album: maxImages,
          max_albums: maxAlbums,
          daily_tokens: dailyTokens,
          updated_at: now,
        }
      )
    );
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed" });
}
