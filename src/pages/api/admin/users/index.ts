import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "@/lib/server/auth";
import { annotateMultiAccounts, toUserSummary, type DbRow } from "@/lib/server/rows";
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

  const db = getDb();
  if (!db) return res.status(200).json([]);

  const { data, error } = await db
    .from("users")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return res.status(500).json({ error: `Database error: ${error.message}` });
  }

  const users = ((data || []) as DbRow[]).map(toUserSummary);
  annotateMultiAccounts(users);
  return res.status(200).json(users);
}
