import type { NextApiRequest, NextApiResponse } from "next";
import { getClaims, splitName } from "@/lib/server/auth";
import { getDb } from "@/lib/server/supabaseAdmin";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const claims = getClaims(req);
  if (!claims) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }

  const db = getDb();
  if (db) {
    const { data } = await db
      .from("users")
      .select("email, tier, name, last_name, image")
      .eq("id", claims.sub)
      .limit(1)
      .maybeSingle();

    if (data) {
      const row = data as {
        email: string | null;
        tier: string | null;
        name: string | null;
        last_name: string | null;
        image: string | null;
      };
      const lastName = row.last_name?.trim() || splitName(row.name)[1] || null;
      return res.status(200).json({
        sub: claims.sub,
        email: row.email || claims.email,
        tier: row.tier || claims.tier,
        last_name: lastName,
        image: row.image || null,
        exp: claims.exp,
      });
    }
  }

  return res.status(200).json(claims);
}
