export interface TokenQuotaState {
  tier: string;
  daily_limit: number;
  used: number;
  remaining: number;
  is_unlimited: boolean;
  date: string;
  token_jwt?: string;
}

interface TokenQuotaJwtPayload {
  sub: string;
  tier: string;
  date: string;
  limit: number;
  used: number;
  exp: number;
}

const TOKEN_JWT_COOKIE = "taggen_token_jwt";
const TOKEN_JWT_STORAGE_PREFIX = "taggen_token_jwt_";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function isClient(): boolean {
  return typeof window !== "undefined";
}

function defaultLimitForTier(tier: string): number {
  return tier.toLowerCase() === "pro" ? -1 : 100;
}

function decodeJwtPayload<T>(jwt: string): T | null {
  try {
    const parts = jwt.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = atob(padded);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

function readCookie(name: string): string | null {
  if (!isClient()) return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function writeCookie(name: string, value: string): void {
  if (!isClient()) return;
  const secureFlag = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${secureFlag}`;
}

export function getStoredQuotaJwt(userId: string, tier: string): string | null {
  if (!isClient()) return null;
  const today = todayUtc();
  const normalizedTier = (tier || "free").toLowerCase();

  const candidates: string[] = [];
  try {
    const lsVal = window.localStorage.getItem(`${TOKEN_JWT_STORAGE_PREFIX}${userId}`);
    if (lsVal) candidates.push(lsVal);
  } catch {
    // Ignore
  }
  const cookieVal = readCookie(TOKEN_JWT_COOKIE);
  if (cookieVal) candidates.push(cookieVal);

  for (const jwt of candidates) {
    const payload = decodeJwtPayload<TokenQuotaJwtPayload>(jwt);
    if (
      payload &&
      payload.sub === userId &&
      payload.tier === normalizedTier &&
      payload.date === today
    ) {
      return jwt;
    }
  }
  return null;
}

export function saveStoredQuotaJwt(userId: string, jwt: string): void {
  if (!isClient() || !jwt) return;
  try {
    window.localStorage.setItem(`${TOKEN_JWT_STORAGE_PREFIX}${userId}`, jwt);
  } catch {
    // Ignore
  }
  writeCookie(TOKEN_JWT_COOKIE, jwt);
  try {
    window.dispatchEvent(new Event("taggen-tokens-change"));
  } catch {
    // Ignore
  }
}

export function getLocalTokenQuota(userId: string, tier: string): TokenQuotaState {
  const normalizedTier = (tier || "free").toLowerCase();
  const today = todayUtc();
  const jwt = getStoredQuotaJwt(userId, normalizedTier);

  if (jwt) {
    const payload = decodeJwtPayload<TokenQuotaJwtPayload>(jwt);
    if (payload) {
      const is_unlimited = payload.limit < 0;
      const remaining = is_unlimited ? -1 : Math.max(0, payload.limit - payload.used);
      return {
        tier: payload.tier,
        daily_limit: payload.limit,
        used: payload.used,
        remaining,
        is_unlimited,
        date: payload.date,
        token_jwt: jwt,
      };
    }
  }

  const limit = defaultLimitForTier(normalizedTier);
  const is_unlimited = limit < 0;
  return {
    tier: normalizedTier,
    daily_limit: limit,
    used: 0,
    remaining: is_unlimited ? -1 : limit,
    is_unlimited,
    date: today,
  };
}

export async function syncTokenQuotaJwt(
  userId: string,
  tier: string,
  authToken?: string | null
): Promise<TokenQuotaState> {
  const existingJwt = getStoredQuotaJwt(userId, tier);
  if (existingJwt) {
    return getLocalTokenQuota(userId, tier);
  }

  try {
    const headers: Record<string, string> = {};
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const res = await fetch("/api/user/token-quota", { headers });
    if (res.ok) {
      const data = (await res.json()) as TokenQuotaState;
      if (data.token_jwt) {
        saveStoredQuotaJwt(userId, data.token_jwt);
      }
      return data;
    }
  } catch {
    // Offline fallback
  }

  return getLocalTokenQuota(userId, tier);
}

export async function consumeJwtToken(
  userId: string,
  tier: string,
  authToken?: string | null,
  count = 1
): Promise<TokenQuotaState> {
  const existingJwt = getStoredQuotaJwt(userId, tier);

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    if (existingJwt) headers["X-Token-Quota"] = existingJwt;

    const res = await fetch("/api/user/token-quota/consume", {
      method: "POST",
      headers,
      body: JSON.stringify({
        count: Math.max(1, count),
        token_jwt: existingJwt || undefined,
      }),
    });

    const data = (await res.json().catch(() => null)) as TokenQuotaState | null;
    if (data?.token_jwt) {
      saveStoredQuotaJwt(userId, data.token_jwt);
    }
    if (data) return data;
  } catch {
    // Fallback if offline
  }

  return getLocalTokenQuota(userId, tier);
}
