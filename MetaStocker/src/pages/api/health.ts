import type { NextApiRequest, NextApiResponse } from "next";
import { getDb } from "@/lib/server/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const db = getDb();
  let database = "offline-fallback";

  if (db) {
    const { error } = await db.from("users").select("id", { head: true }).limit(1);
    database = error ? `unhealthy: ${error.message}` : "connected";
  }

  return res.status(200).json({
    status: "ok",
    engine: "nextjs",
    framework: "next",
    version: "0.1.0",
    database,
  });
}
