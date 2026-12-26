import type { NextApiRequest, NextApiResponse } from "next";
import { readCookie } from "./auth";
import { verifyJwt } from "./jwt";

export const TOKEN_QUOTA_COOKIE = "taggen_token_jwt";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

export interface TokenQuotaClaims {
  sub: string;
  tier: string;
  date: string;
  limit: number;
  used: number;
  exp: number;
}

export interface TokenQuotaResponse {
  token_jwt: string;
  allowed: boolean;
  tier: string;
  daily_limit: number;
  used: number;
  remaining: number;
  is_unlimited: boolean;
  date: string;
}

export function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export function readQuotaJwt(
  req: NextApiRequest,
  bodyJwt?: unknown
): string | null {
  if (typeof bodyJwt === "string" && bodyJwt.trim()) return bodyJwt.trim();

  const header = req.headers["x-token-quota"];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  if (fromHeader && fromHeader.trim()) return fromHeader.trim();

  return readCookie(req, TOKEN_QUOTA_COOKIE);
}

export function verifyQuotaJwt(token: string | null): TokenQuotaClaims | null {
  if (!token) return null;
  return verifyJwt<TokenQuotaClaims>(token);
}

export function createQuotaClaims(
  sub: string,
  tier: string,
  dailyLimit: number
): TokenQuotaClaims {
  return {
    sub,
    tier,
    date: todayUtc(),
    limit: dailyLimit,
    used: 0,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 2,
  };
}

export function buildQuotaResponse(
  claims: TokenQuotaClaims,
  tokenJwt: string
): TokenQuotaResponse {
  const isUnlimited = claims.limit < 0;
  const remaining = isUnlimited ? -1 : Math.max(0, claims.limit - claims.used);
  return {
    token_jwt: tokenJwt,
    allowed: isUnlimited || remaining > 0,
    tier: claims.tier,
    daily_limit: claims.limit,
    used: claims.used,
    remaining,
    is_unlimited: isUnlimited,
    date: claims.date,
  };
}

export function setQuotaCookie(res: NextApiResponse, tokenJwt: string): void {
  res.setHeader(
    "Set-Cookie",
    `${TOKEN_QUOTA_COOKIE}=${tokenJwt}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax`
  );
}
