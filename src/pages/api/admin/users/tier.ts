import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "@/lib/server/auth";
import { toUserSummary, type DbRow } from "@/lib/server/rows";
import { getDb, nowIso } from "@/lib/server/supabaseAdmin";

interface TierBody {
  user_id?: string;
  tier?: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const admin = await requireAdmin(req);
  if (!admin.ok) {
    return res.status(admin.status).json({ error: admin.error });
  }

  const body = (req.body || {}) as TierBody;
  const targetId = body.user_id?.trim() || admin.claims.sub;
  const tier = (body.tier || "").trim().toLowerCase();

  if (tier !== "free" && tier !== "pro") {
    return res.status(400).json({ error: "Invalid tier. Must be 'free' or 'pro'" });
  }

  const db = getDb();
  if (!db) return res.status(404).json({ error: "User not found" });

  const { data, error } = await db
    .from("users")
    .update({ tier, updated_at: nowIso() })
    .eq("id", targetId)
    .select("*")
    .maybeSingle();

  if (error) {
    return res.status(500).json({ error: `Database error: ${error.message}` });
  }
  if (!data) {
    return res.status(404).json({ error: "User not found" });
  }

  return res.status(200).json(toUserSummary(data as DbRow));
}
