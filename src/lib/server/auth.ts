import type { NextApiRequest, NextApiResponse } from "next";
import { verifyJwt, type AuthClaims } from "./jwt";
import { getDb } from "./supabaseAdmin";

const SESSION_COOKIE_NAME = "taggen_session";
const AUTH_TOKEN_COOKIE_NAME = "taggen_auth_token";
const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export interface Row {
  [key: string]: unknown;
}

export function getBearerToken(req: NextApiRequest): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token ? token : null;
}

export function getClaims(req: NextApiRequest): AuthClaims | null {
  const bearer = getBearerToken(req);
  if (bearer) {
    const claims = verifyJwt<AuthClaims>(bearer);
    if (claims) return claims;
  }

  const tokenCookie = readCookie(req, AUTH_TOKEN_COOKIE_NAME);
  if (tokenCookie) {
    const claims = verifyJwt<AuthClaims>(tokenCookie);
    if (claims) return claims;
  }

  const sessionCookie = readCookie(req, SESSION_COOKIE_NAME);
  if (sessionCookie) {
    try {
      const parsed = JSON.parse(sessionCookie) as { token?: string };
      if (parsed?.token) {
        return verifyJwt<AuthClaims>(parsed.token);
      }
    } catch {
      // Malformed session cookie
    }
  }

  return null;
}

function isHttpsRequest(req: NextApiRequest): boolean {
  const proto = req.headers["x-forwarded-proto"];
  const protoStr = Array.isArray(proto) ? proto[0] : proto;
  if (protoStr) return protoStr.split(",")[0].trim() === "https";
  return process.env.NODE_ENV === "production";
}

export interface ServerSessionPayload {
  token: string;
  user: {
    id: string;
    email: string;
    tier: string;
    lastName?: string;
    image?: string;
  };
}

export function setSessionCookies(
  req: NextApiRequest,
  res: NextApiResponse,
  session: ServerSessionPayload
): void {
  const secure = isHttpsRequest(req) ? "; Secure" : "";
  const encodedSession = encodeURIComponent(JSON.stringify(session));
  res.setHeader("Set-Cookie", [
    `${SESSION_COOKIE_NAME}=${encodedSession}; Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE}; SameSite=Lax${secure}`,
    `${AUTH_TOKEN_COOKIE_NAME}=${encodeURIComponent(session.token)}; Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE}; SameSite=Lax; HttpOnly${secure}`,
  ]);
}

export function clearSessionCookies(req: NextApiRequest, res: NextApiResponse): void {
  const secure = isHttpsRequest(req) ? "; Secure" : "";
  res.setHeader("Set-Cookie", [
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax${secure}`,
    `${AUTH_TOKEN_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly${secure}`,
  ]);
}

export function readCookie(req: NextApiRequest, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    const prefix = `${name}=`;
    if (trimmed.startsWith(prefix)) {
      const value = trimmed.slice(prefix.length);
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

export function extractClientIp(req: NextApiRequest): string | null {
  const candidates = [
    req.headers["cf-connecting-ip"],
    req.headers["x-vercel-forwarded-for"],
    req.headers["x-forwarded-for"],
    req.headers["x-real-ip"],
  ];

  for (const raw of candidates) {
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (!value) continue;
    const first = value.split(",")[0].trim();
    if (first) return first.slice(0, 128);
  }
  return null;
}

export function extractDeviceId(req: NextApiRequest, bodyDeviceId?: unknown): string | null {
  if (typeof bodyDeviceId === "string" && bodyDeviceId.trim()) {
    return bodyDeviceId.trim().slice(0, 128);
  }
  const header = req.headers["x-device-id"];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  if (fromHeader && fromHeader.trim()) return fromHeader.trim().slice(0, 128);
  return readCookie(req, "taggen_device_id");
}

export function extractDevicePlatform(req: NextApiRequest, bodyPlatform?: unknown): string {
  if (typeof bodyPlatform === "string" && bodyPlatform.trim()) {
    return bodyPlatform.trim().slice(0, 128);
  }
  const header = req.headers["x-device-platform"];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  if (fromHeader && fromHeader.trim()) return fromHeader.trim().slice(0, 128);

  const fromCookie = readCookie(req, "taggen_device_platform");
  if (fromCookie) return fromCookie;

  const ua = (req.headers["user-agent"] || "").toLowerCase();
  if (!ua) return "Standard Web Client";

  const os = ua.includes("windows")
    ? "Windows"
    : ua.includes("android")
      ? "Android"
      : ua.includes("iphone") || ua.includes("ipad")
        ? "iOS"
        : ua.includes("mac os") || ua.includes("macintosh")
          ? "macOS"
          : ua.includes("linux")
            ? "Linux"
            : null;
  if (!os) return "Standard Web Client";

  const browser = ua.includes("edg/")
    ? "Edge"
    : ua.includes("chrome/")
      ? "Chrome"
      : ua.includes("firefox/")
        ? "Firefox"
        : ua.includes("safari/")
          ? "Safari"
          : "Web Client";

  return `${os} • ${browser}`;
}

function configuredAdminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  );
}

/** True when the JWT belongs to an admin (admin token, ADMIN_EMAILS, or users.is_admin). */
export async function isAdminClaims(claims: AuthClaims): Promise<boolean> {
  if (claims.tier === "admin") return true;

  const adminEmails = configuredAdminEmails();
  if (claims.email && adminEmails.has(claims.email.toLowerCase())) return true;

  const db = getDb();
  if (!db) return false;

  const { data, error } = await db
    .from("users")
    .select("is_admin")
    .eq("id", claims.sub)
    .maybeSingle();

  if (error || !data) return false;
  return Boolean((data as { is_admin?: boolean }).is_admin);
}

export type AdminCheck =
  | { ok: true; claims: AuthClaims }
  | { ok: false; status: number; error: string };

export async function requireAdmin(req: NextApiRequest): Promise<AdminCheck> {
  const claims = getClaims(req);
  if (!claims) {
    return { ok: false, status: 401, error: "Admin authentication required" };
  }
  if (await isAdminClaims(claims)) {
    return { ok: true, claims };
  }
  return { ok: false, status: 403, error: "Admin privileges required" };
}

export function toMs(value: unknown): number | null {
  if (!value) return null;
  if (typeof value === "number") return value;
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? null : parsed;
}

export function splitName(full: string | null | undefined): [string | null, string | null] {
  const raw = (full || "").trim();
  if (!raw) return [null, null];
  const [first, ...rest] = raw.split(/\s+/);
  const last = rest.join(" ");
  return [first || null, last || null];
}
