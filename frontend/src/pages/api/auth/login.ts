import type { NextApiRequest, NextApiResponse } from "next";
import bcrypt from "bcryptjs";
import {
  createAuthToken,
  extractClientIp,
  extractDeviceId,
  extractDevicePlatform,
  isSupabaseConfigured,
  pgNowIso,
  setSessionCookies,
  splitName,
  supabaseGetOne,
  supabaseUpdate,
  toMs,
} from "@/lib/server/auth";

interface UserRow {
  id: string;
  email: string;
  password: string;
  tier?: string | null;
  name?: string | null;
  last_name?: string | null;
  image?: string | null;
  is_blocked?: boolean | number | string | null;
  block_reason?: string | null;
  blocked_until?: string | number | null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = (typeof req.body === "object" && req.body ? req.body : {}) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email) {
    return res.status(400).json({ error: "Email is required" });
  }

  if (isSupabaseConfigured()) {
    let user: UserRow | null;
    try {
      const query = `select=id,email,password,tier,name,last_name,image,is_blocked,block_reason,blocked_until&email=eq.${encodeURIComponent(email)}&limit=1`;
      user = await supabaseGetOne<UserRow>("users", query);
    } catch (err) {
      const message = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "Database query failed";
      return res.status(500).json({ error: `Database query error: ${message}` });
    }

    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const storedPassword = user.password || "";
    if (storedPassword === "oauth_google") {
      return res.status(401).json({
        error: "This account uses Google Sign-In. Please click 'Continue with Google'.",
      });
    }

    const matches = storedPassword.length > 0 && bcrypt.compareSync(password, storedPassword);
    if (!matches) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const blockedUntil = toMs(user.blocked_until);
    const isBlockedFlag = user.is_blocked === true || user.is_blocked === 1 || user.is_blocked === "true";
    if (isBlockedFlag && (blockedUntil === null || blockedUntil > Date.now())) {
      const reason = user.block_reason?.trim() || "Your account has been suspended.";
      return res.status(403).json({ error: reason });
    }

    const consent = typeof body.consent_status === "string" && body.consent_status.trim()
      ? body.consent_status.trim()
      : null;

    void supabaseUpdate("users", `id=eq.${encodeURIComponent(user.id)}`, {
      last_active_at: pgNowIso(),
      last_ip: extractClientIp(req),
      device_id: extractDeviceId(req, body.device_id),
      device_platform: extractDevicePlatform(req, body.device_platform),
      consent_status: consent,
      updated_at: pgNowIso(),
    }).catch(() => {});

    const resolvedEmail = user.email || email;
    const tier = user.tier?.trim() || "free";
    const lastName = user.last_name?.trim() || splitName(user.name).lastName || null;
    const image = user.image?.trim() || null;

    let token: string;
    try {
      token = createAuthToken(user.id, resolvedEmail, tier);
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : "JWT signing failed" });
    }

    setSessionCookies(req, res, {
      token,
      user: { id: user.id, email: resolvedEmail, tier, lastName, image },
    });

    return res.status(200).json({
      token,
      user_id: user.id,
      email: resolvedEmail,
      tier,
      last_name: lastName,
      image,
    });
  }

  // Offline fallback when database is not configured
  const userId = "offline-user-id";
  const tier = "free";
  let token: string;
  try {
    token = createAuthToken(userId, email, tier);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : "JWT signing failed" });
  }

  setSessionCookies(req, res, {
    token,
    user: { id: userId, email, tier },
  });

  return res.status(200).json({
    token,
    user_id: userId,
    email,
    tier,
  });
}
