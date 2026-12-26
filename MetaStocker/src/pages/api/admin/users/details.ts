import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "@/lib/server/auth";
import { fetchUserDetails } from "@/lib/server/adminData";
import { getDb } from "@/lib/server/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const admin = await requireAdmin(req);
  if (!admin.ok) {
    return res.status(admin.status).json({ error: admin.error });
  }

  const requested = Array.isArray(req.query.user_id)
    ? req.query.user_id[0]
    : req.query.user_id;
  const targetId = (requested || admin.claims.sub).trim();

  const db = getDb();
  if (!db) return res.status(404).json({ error: "User not found" });

  try {
    const details = await fetchUserDetails(db, targetId);
    if (!details) return res.status(404).json({ error: "User not found" });
    return res.status(200).json(details);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database error";
    return res.status(500).json({ error: `Database error: ${message}` });
  }
}
