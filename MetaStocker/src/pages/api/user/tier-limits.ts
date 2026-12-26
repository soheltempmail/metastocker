import type { NextApiRequest, NextApiResponse } from "next";
import { normalizeTier, resolveTierLimits } from "@/lib/server/tierLimits";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const requested = Array.isArray(req.query.tier) ? req.query.tier[0] : req.query.tier;
  const tier = normalizeTier(requested);
  const limits = await resolveTierLimits(tier);

  res.setHeader(
    "Cache-Control",
    "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
  );

  return res.status(200).json({
    tier,
    max_images_per_album: Math.max(1, limits.max_images_per_album),
    max_keys: tier === "pro" ? 25 : 5,
    hourly_request_limit: Math.max(1, limits.max_requests),
    daily_tokens: limits.daily_tokens,
    is_unlimited: limits.daily_tokens < 0,
  });
}
