import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "@/lib/server/auth";
import { getDb } from "@/lib/server/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "DELETE") {
    res.setHeader("Allow", "DELETE");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const admin = await requireAdmin(req);
  if (!admin.ok) {
    return res.status(admin.status).json({ error: admin.error });
  }

  const raw = req.query.user_id;
  const targetId = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  if (!targetId) {
    return res.status(400).json({ error: "User ID is required" });
  }
  if (targetId === admin.claims.sub) {
    return res.status(400).json({
      error: "Cannot delete the currently authenticated admin account",
    });
  }

  const db = getDb();
  if (!db) {
    return res.status(503).json({ error: "Database unavailable" });
  }

  const { data, error } = await db
    .from("users")
    .select("is_admin")
    .eq("id", targetId)
    .limit(1)
    .maybeSingle();

  if (error) {
    return res.status(500).json({ error: `Database error: ${error.message}` });
  }
  if (!data) {
    return res.status(404).json({ error: "User not found" });
  }
  if ((data as { is_admin?: boolean }).is_admin) {
    return res.status(403).json({ error: "Administrator accounts cannot be deleted here" });
  }

  const { error: deleteError } = await db.from("users").delete().eq("id", targetId);
  if (deleteError) {
    return res.status(500).json({ error: `Database error: ${deleteError.message}` });
  }

  return res.status(200).json({ deleted: true, user_id: targetId });
}
