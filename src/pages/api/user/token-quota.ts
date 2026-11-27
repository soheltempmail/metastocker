import type { NextApiRequest, NextApiResponse } from "next";
import { getClaims } from "@/lib/server/auth";
import { resolveDailyLimit } from "@/lib/server/tierLimits";
import {
  buildQuotaResponse,
  createQuotaClaims,
  readQuotaJwt,
  setQuotaCookie,
  todayUtc,
  verifyQuotaJwt,
} from "@/lib/server/tokenQuota";
import { signJwt } from "@/lib/server/jwt";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const claims = getClaims(req);
  const userId = claims?.sub || "guest";
  const tier = (claims?.tier || "free").toLowerCase();
  const today = todayUtc();

  // Reuse a still-valid signed quota JWT without hitting the database.
  const existingJwt = readQuotaJwt(req);
  const existing = verifyQuotaJwt(existingJwt);
  if (
    existingJwt &&
    existing &&
    existing.sub === userId &&
    existing.tier === tier &&
    existing.date === today
  ) {
    setQuotaCookie(res, existingJwt);
    return res.status(200).json(buildQuotaResponse(existing, existingJwt));
  }

  const dailyLimit = await resolveDailyLimit(tier);
  const next = createQuotaClaims(userId, tier, dailyLimit);
  const jwt = signJwt({ ...next });

  setQuotaCookie(res, jwt);
  return res.status(200).json(buildQuotaResponse(next, jwt));
}
