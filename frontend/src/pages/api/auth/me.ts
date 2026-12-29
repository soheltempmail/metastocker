import type { NextApiRequest, NextApiResponse } from "next";
import {
  getClaimsFromRequest,
  isSupabaseConfigured,
  splitName,
  supabaseGetOne,
} from "@/lib/server/auth";

interface MeRow {
  email?: string | null;
  tier?: string | null;
  name?: string | null;
  last_name?: string | null;
  image?: string | null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const claims = getClaimsFromRequest(req);
  if (!claims) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }

  if (isSupabaseConfigured()) {
    try {
      const row = await supabaseGetOne<MeRow>(
        "users",
        `select=email,tier,name,last_name,image&id=eq.${encodeURIComponent(claims.sub)}&limit=1`
      );
      if (row) {
        return res.status(200).json({
          sub: claims.sub,
          email: row.email || claims.email,
          tier: row.tier || claims.tier,
          last_name: row.last_name?.trim() || splitName(row.name).lastName || null,
          image: row.image || null,
          exp: claims.exp,
        });
      }
    } catch {
      // Fall back to JWT claims if profile lookup fails
    }
  }

  return res.status(200).json(claims);
}
