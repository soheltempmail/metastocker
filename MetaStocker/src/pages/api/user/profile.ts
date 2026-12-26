import type { NextApiRequest, NextApiResponse } from "next";
import { getClaims, toMs } from "@/lib/server/auth";
import { getDb } from "@/lib/server/supabaseAdmin";

interface ProfileRow {
  id: string;
  email: string | null;
  tier: string | null;
  created_at: string | null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const claims = getClaims(req);
  const userId = claims?.sub || "guest-user";

  const db = getDb();
  if (db) {
    const { data } = await db
      .from("users")
      .select("id, email, tier, created_at")
      .eq("id", userId)
      .limit(1)
      .maybeSingle();

    if (data) {
      const row = data as ProfileRow;
      return res.status(200).json({
        user_id: row.id,
        email: row.email || "",
        tier: row.tier || "free",
        created_at: toMs(row.created_at) ?? 0,
      });
    }
  }

  return res.status(200).json({
    user_id: userId,
    email: "user@taggen.local",
    tier: "free",
    created_at: 0,
  });
}
