import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "@/lib/server/auth";
import { toUserSummary, type DbRow } from "@/lib/server/rows";
import { getDb, nowIso } from "@/lib/server/supabaseAdmin";

interface BlockBody {
  user_id?: string;
  is_blocked?: boolean;
  block_reason?: string | null;
  block_days?: number | null;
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

  const body = (req.body || {}) as BlockBody;
  const targetId = body.user_id?.trim() || admin.claims.sub;
  const isBlocked = Boolean(body.is_blocked);
  const days = Math.max(1, Number(body.block_days) || 30);

  const blockedUntil = isBlocked
    ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
    : null;

  const db = getDb();
  if (!db) return res.status(404).json({ error: "User not found" });

  const { data, error } = await db
    .from("users")
    .update({
      is_blocked: isBlocked,
      block_reason: body.block_reason ?? null,
      block_days: isBlocked ? days : null,
      blocked_until: blockedUntil,
      updated_at: nowIso(),
    })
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
