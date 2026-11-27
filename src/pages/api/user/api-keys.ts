import type { NextApiRequest, NextApiResponse } from "next";
import { randomUUID } from "node:crypto";
import { getClaims } from "@/lib/server/auth";
import { getDb, nowIso } from "@/lib/server/supabaseAdmin";

interface SaveKeyBody {
  provider?: string;
  key?: string;
  gmail?: string;
}

interface ApiKeyRow {
  id: string;
  provider: string;
  created_at: string | null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const claims = getClaims(req);
  if (!claims) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const db = getDb();

  if (req.method === "GET") {
    if (!db) return res.status(200).json([]);

    const { data, error } = await db
      .from("api_keys")
      .select("id, provider, created_at")
      .eq("user_id", claims.sub)
      .order("created_at", { ascending: false });

    if (error) {
      return res.status(500).json({ error: `Database error: ${error.message}` });
    }

    return res.status(200).json(
      ((data || []) as ApiKeyRow[]).map((row) => ({
        id: row.id,
        provider: row.provider,
        created_at: row.created_at || "",
      }))
    );
  }

  if (req.method === "POST") {
    const body = (req.body || {}) as SaveKeyBody;
    if (!body.provider || !body.key) {
      return res.status(400).json({ error: "Provider and key are required" });
    }

    const keyId = randomUUID();
    const now = nowIso();

    if (db) {
      const { error } = await db.from("api_keys").insert({
        id: keyId,
        user_id: claims.sub,
        provider: body.provider,
        key: body.key,
        gmail: body.gmail || null,
        created_at: now,
        updated_at: now,
      });

      if (error) {
        return res.status(500).json({ error: `Database error: ${error.message}` });
      }
    }

    return res.status(200).json({
      id: keyId,
      provider: body.provider,
      created_at: now,
    });
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed" });
}
