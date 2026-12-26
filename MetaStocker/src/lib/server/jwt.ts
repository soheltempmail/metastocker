import { createHmac, timingSafeEqual } from "node:crypto";

export interface AuthClaims {
  sub: string;
  email: string;
  tier: string;
  exp: number;
}

const DEV_SECRET = "metastocker-development-secret";

/** Secret resolution order: JWT_SECRET, then AUTH_SECRET, then NEXTAUTH_SECRET. */
function getJwtSecret(): string {
  const secret =
    process.env.JWT_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET;

  if (secret) return secret;

  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET is not configured");
  }

  return DEV_SECRET;
}

function base64UrlEncode(value: Buffer | string): string {
  return Buffer.from(value)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(value: string): Buffer {
  const padded = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(value.length + ((4 - (value.length % 4)) % 4), "=");
  return Buffer.from(padded, "base64");
}

export function signJwt(claims: Record<string, unknown>): string {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(JSON.stringify(claims));
  const data = `${header}.${payload}`;
  const signature = createHmac("sha256", getJwtSecret())
    .update(data)
    .digest();
  return `${data}.${base64UrlEncode(signature)}`;
}

export function verifyJwt<T = AuthClaims>(token: string): T | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  const expected = createHmac("sha256", getJwtSecret())
    .update(`${header}.${payload}`)
    .digest();
  const actual = base64UrlDecode(signature);

  if (actual.length !== expected.length) return null;
  if (!timingSafeEqual(actual, expected)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(payload).toString("utf8")) as T;
    if (typeof (parsed as { exp?: number }).exp === "number") {
      if ((parsed as { exp: number }).exp <= Math.floor(Date.now() / 1000)) {
        return null;
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Creates the 30-day session token the SPA stores in cookie & localStorage after login/registration. */
export function createAuthToken(userId: string, email: string, tier: string): string {
  return signJwt({
    sub: userId,
    email,
    tier,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
  });
}
