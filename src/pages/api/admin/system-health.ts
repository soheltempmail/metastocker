import type { NextApiRequest, NextApiResponse } from "next";
import { requireAdmin } from "@/lib/server/auth";
import { getDb } from "@/lib/server/supabaseAdmin";

function parseDbRegion(): string {
  const url = process.env.DATABASE_URL;
  if (!url) return "not-configured";

  const afterAt = url.split("@")[1] || url;
  const host = afterAt.split(/[:/?]/)[0].trim();

  if (host.endsWith(".pooler.supabase.com")) {
    const prefix = host.slice(0, -".pooler.supabase.com".length);
    return prefix || host;
  }
  if (host.endsWith(".supabase.co")) return "supabase-direct";
  return host || "unknown";
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const admin = await requireAdmin(req);
  if (!admin.ok) {
    return res.status(admin.status).json({ error: admin.error });
  }

  const region = parseDbRegion();
  const checkedAt = Date.now();
  const db = getDb();

  if (db) {
    const started = Date.now();
    const { count, error } = await db
      .from("users")
      .select("id", { count: "exact", head: true });
    const latency = Date.now() - started;

    if (!error) {
      return res.status(200).json({
        connected: true,
        latency_ms: latency,
        users_in_db: count ?? 0,
        region,
        checked_at: checkedAt,
      });
    }
  }

  return res.status(200).json({
    connected: false,
    latency_ms: 0,
    users_in_db: 0,
    region,
    checked_at: checkedAt,
  });
}
