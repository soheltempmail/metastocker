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
  type TokenQuotaClaims,
} from "@/lib/server/tokenQuota";
import { signJwt } from "@/lib/server/jwt";

interface ConsumeBody {
  count?: number;
  token_jwt?: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = (req.body || {}) as ConsumeBody;
  const claims = getClaims(req);
  const userId = claims?.sub || "guest";
  const tier = (claims?.tier || "free").toLowerCase();
  const today = todayUtc();
  const amount = Math.max(1, Number(body.count) || 1);

  const existing = verifyQuotaJwt(readQuotaJwt(req, body.token_jwt));

  let current: TokenQuotaClaims;
  if (
    existing &&
    existing.sub === userId &&
    existing.tier === tier &&
    existing.date === today
  ) {
    current = existing;
  } else {
    current = createQuotaClaims(userId, tier, await resolveDailyLimit(tier));
  }

  const isUnlimited = current.limit < 0;

  if (!isUnlimited && current.used + amount > current.limit) {
    const rejectedJwt = signJwt({ ...current });
    return res.status(429).json(buildQuotaResponse(current, rejectedJwt));
  }

  current = { ...current, used: current.used + amount };
  const jwt = signJwt({ ...current });

  setQuotaCookie(res, jwt);
  return res.status(200).json(buildQuotaResponse(current, jwt));
}
