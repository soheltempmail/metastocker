import type { NextApiRequest } from "next";
import { verifyJwt, type AuthClaims } from "./jwt";
import { getDb } from "./supabaseAdmin";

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
  const token = getBearerToken(req);
  if (!token) return null;
  return verifyJwt<AuthClaims>(token);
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
