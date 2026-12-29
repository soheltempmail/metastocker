import crypto from "crypto";
import type { NextApiRequest, NextApiResponse } from "next";

export const SESSION_COOKIE_NAME = "taggen_session";
export const AUTH_TOKEN_COOKIE_NAME = "taggen_auth_token";
export const OAUTH_STATE_COOKIE_NAME = "taggen_oauth_state";
const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const DEFAULT_SUPABASE_URL = "https://qzuhzjjgqdhyjpbtvxkj.supabase.co";

export interface AuthClaims {
  sub: string;
  email: string;
  tier: string;
  typ: string;
  exp?: number;
}

export interface SessionUser {
  id: string;
  email: string;
  tier: string;
  lastName?: string | null;
  image?: string | null;
}

export interface ServerSessionPayload {
  token: string;
  user: SessionUser;
}

function envNonEmpty(name: string): string | null {
  const val = process.env[name]?.trim();
  return val ? val : null;
}

export function getJwtSecret(): string {
  for (const name of ["JWT_SECRET", "AUTH_SECRET", "NEXTAUTH_SECRET"]) {
    const val = process.env[name];
    if (val && val.length > 0) return val;
  }
  throw new Error("JWT_SECRET is not configured");
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): Buffer {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}

export function signHs256Jwt(payload: Record<string, unknown>): string {
  const secret = getJwtSecret();
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto.createHmac("sha256", secret).update(signingInput).digest();
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

export function verifyAuthJwt(token: string): AuthClaims | null {
  let secret: string;
  try {
    secret = getJwtSecret();
  } catch {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(base64UrlDecode(headerB64).toString("utf8")) as { alg?: string };
    if (header.alg !== "HS256") return null;

    const expected = crypto.createHmac("sha256", secret).update(`${headerB64}.${payloadB64}`).digest();
    const actual = base64UrlDecode(sigB64);
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return null;
    }

    const claims = JSON.parse(base64UrlDecode(payloadB64).toString("utf8")) as AuthClaims;
    if (!claims || typeof claims.sub !== "string" || claims.typ !== "auth") return null;
    if (typeof claims.exp !== "number" || claims.exp <= Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}

export function createAuthToken(userId: string, email: string, tier: string): string {
  const nowSecs = Math.floor(Date.now() / 1000);
  return signHs256Jwt({
    sub: userId,
    email,
    tier,
    typ: "auth",
    exp: nowSecs + SESSION_COOKIE_MAX_AGE,
  });
}

export function readHeader(req: NextApiRequest, name: string): string | null {
  const raw = req.headers[name.toLowerCase()];
  if (typeof raw === "string") return raw.trim() || null;
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0].trim() || null;
  return null;
}

export function readCookie(req: NextApiRequest, name: string): string | null {
  const raw = readHeader(req, "cookie");
  if (!raw) return null;
  const prefix = `${name}=`;
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(prefix)) continue;
    const value = trimmed.slice(prefix.length);
    if (!value) return null;
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

export function getClaimsFromRequest(req: NextApiRequest): AuthClaims | null {
  const auth = readHeader(req, "authorization");
  if (auth?.startsWith("Bearer ")) {
    const bearer = auth.slice(7).trim();
    if (bearer) {
      const claims = verifyAuthJwt(bearer);
      if (claims) return claims;
    }
  }

  const tokenCookie = readCookie(req, AUTH_TOKEN_COOKIE_NAME);
  if (tokenCookie) {
    const claims = verifyAuthJwt(tokenCookie);
    if (claims) return claims;
  }

  const sessionCookie = readCookie(req, SESSION_COOKIE_NAME);
  if (sessionCookie) {
    try {
      const parsed = JSON.parse(sessionCookie) as { token?: string };
      if (typeof parsed?.token === "string" && parsed.token) {
        return verifyAuthJwt(parsed.token);
      }
    } catch {
      return null;
    }
  }

  return null;
}

export function isHttpsRequest(req: NextApiRequest): boolean {
  const proto = readHeader(req, "x-forwarded-proto");
  if (proto) {
    return proto.split(",")[0].trim() === "https";
  }
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
}

function appendSetCookie(res: NextApiResponse, cookies: string[]): void {
  const existing = res.getHeader("Set-Cookie");
  const list = Array.isArray(existing)
    ? existing.map(String)
    : typeof existing === "string"
      ? [existing]
      : [];
  res.setHeader("Set-Cookie", [...list, ...cookies]);
}

export function setSessionCookies(
  req: NextApiRequest,
  res: NextApiResponse,
  session: ServerSessionPayload
): void {
  const secure = isHttpsRequest(req) ? "; Secure" : "";
  const cleanUser: Record<string, unknown> = {
    id: session.user.id,
    email: session.user.email,
    tier: session.user.tier,
  };
  if (session.user.lastName) cleanUser.lastName = session.user.lastName;
  if (session.user.image) cleanUser.image = session.user.image;

  const encodedSession = encodeURIComponent(JSON.stringify({ token: session.token, user: cleanUser }));
  const encodedToken = encodeURIComponent(session.token);

  appendSetCookie(res, [
    `${SESSION_COOKIE_NAME}=${encodedSession}; Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE}; SameSite=Lax${secure}`,
    `${AUTH_TOKEN_COOKIE_NAME}=${encodedToken}; Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE}; SameSite=Lax; HttpOnly${secure}`,
  ]);
}

export function clearSessionCookies(req: NextApiRequest, res: NextApiResponse): void {
  const secure = isHttpsRequest(req) ? "; Secure" : "";
  appendSetCookie(res, [
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${secure}`,
    `${AUTH_TOKEN_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly${secure}`,
  ]);
}

export function clearOAuthStateCookie(req: NextApiRequest, res: NextApiResponse): void {
  const secure = isHttpsRequest(req) ? "; Secure" : "";
  appendSetCookie(res, [`${OAUTH_STATE_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${secure}`]);
}

export function splitName(fullName?: string | null): { firstName: string | null; lastName: string | null } {
  const cleaned = fullName?.trim();
  if (!cleaned) return { firstName: null, lastName: null };
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return { firstName: parts[0], lastName: null };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function extractClientIp(req: NextApiRequest): string | null {
  for (const name of ["cf-connecting-ip", "x-vercel-forwarded-for", "x-forwarded-for", "x-real-ip"]) {
    const val = readHeader(req, name);
    if (val) {
      const first = val.split(",")[0]?.trim();
      if (first) return first.slice(0, 128);
    }
  }
  return null;
}

export function extractDeviceId(req: NextApiRequest, bodyDeviceId?: unknown): string | null {
  if (typeof bodyDeviceId === "string" && bodyDeviceId.trim()) {
    return bodyDeviceId.trim().slice(0, 128);
  }
  const header = readHeader(req, "x-device-id");
  if (header) return header.slice(0, 128);
  return readCookie(req, "taggen_device_id");
}

export function extractDevicePlatform(req: NextApiRequest, bodyPlatform?: unknown): string {
  if (typeof bodyPlatform === "string" && bodyPlatform.trim()) {
    return bodyPlatform.trim().slice(0, 128);
  }
  const header = readHeader(req, "x-device-platform");
  if (header) return header.slice(0, 128);
  const cookie = readCookie(req, "taggen_device_platform");
  if (cookie) return cookie.slice(0, 128);
  return "Standard Web Client";
}

export function resolveGoogleRedirectUri(req: NextApiRequest): string {
  for (const name of ["PUBLIC_SITE_URL", "APP_URL", "NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_APP_URL"]) {
    const val = envNonEmpty(name);
    if (val) {
      return `${val.replace(/\/+$/, "")}/api/auth/callback/google`;
    }
  }

  const rawHost = readHeader(req, "x-forwarded-host") || readHeader(req, "host") || "";
  if (rawHost.startsWith("localhost:") || rawHost.startsWith("127.0.0.1:")) {
    const host = rawHost.startsWith("127.0.0.1:") ? "localhost:3000" : rawHost;
    return `http://${host}/api/auth/callback/google`;
  }

  throw new Error("PUBLIC_SITE_URL is not configured");
}

export function getSupabaseConfig(): { url: string; serviceRoleKey: string } | null {
  const serviceRoleKey = envNonEmpty("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceRoleKey) return null;
  const url = (
    envNonEmpty("NEXT_PUBLIC_SUPABASE_URL") ||
    envNonEmpty("SUPABASE_URL") ||
    DEFAULT_SUPABASE_URL
  ).replace(/\/+$/, "");
  return { url, serviceRoleKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function pgNowIso(): string {
  return new Date().toISOString();
}

export interface PgError {
  status: number;
  code?: string;
  message: string;
}

async function supabaseFetch(
  method: string,
  table: string,
  query: string,
  body?: unknown,
  prefer?: string
): Promise<Response> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw { status: 503, message: "Database is not configured" } satisfies PgError;

  const url = query ? `${cfg.url}/rest/v1/${table}?${query}` : `${cfg.url}/rest/v1/${table}`;
  const headers: Record<string, string> = {
    apikey: cfg.serviceRoleKey,
    Authorization: `Bearer ${cfg.serviceRoleKey}`,
  };
  if (prefer) headers.Prefer = prefer;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  return fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function parsePgError(res: Response): Promise<PgError> {
  const text = await res.text().catch(() => "");
  try {
    const parsed = JSON.parse(text) as { message?: string; code?: string };
    return {
      status: res.status,
      code: parsed.code,
      message: parsed.message || text.slice(0, 500) || `HTTP ${res.status}`,
    };
  } catch {
    return {
      status: res.status,
      message: text.slice(0, 500) || `HTTP ${res.status}`,
    };
  }
}

export async function supabaseGetOne<T = Record<string, unknown>>(
  table: string,
  query: string
): Promise<T | null> {
  const res = await supabaseFetch("GET", table, query);
  if (!res.ok) {
    throw await parsePgError(res);
  }
  const rows = (await res.json()) as T[];
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

export async function supabaseInsert(table: string, row: Record<string, unknown>): Promise<void> {
  const res = await supabaseFetch("POST", table, "", row, "return=minimal");
  if (!res.ok) {
    throw await parsePgError(res);
  }
}

export async function supabaseUpdate(
  table: string,
  query: string,
  patch: Record<string, unknown>
): Promise<void> {
  const res = await supabaseFetch("PATCH", table, query, patch, "return=minimal");
  if (!res.ok) {
    throw await parsePgError(res);
  }
}

export function toMs(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? null : ms;
  }
  return null;
}
