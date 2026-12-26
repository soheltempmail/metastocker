import type { NextApiRequest, NextApiResponse } from "next";
import bcrypt from "bcryptjs";
import { createAuthToken } from "@/lib/server/jwt";
import {
  extractClientIp,
  extractDeviceId,
  extractDevicePlatform,
  setSessionCookies,
  splitName,
  toMs,
} from "@/lib/server/auth";
import { getDb, nowIso } from "@/lib/server/supabaseAdmin";

interface LoginBody {
  email?: string;
  password?: string;
  device_id?: string;
  device_platform?: string;
  consent_status?: string;
}

interface LoginRow {
  id: string;
  email: string | null;
  password: string | null;
  tier: string | null;
  name: string | null;
  last_name: string | null;
  image: string | null;
  is_blocked: boolean | null;
  block_reason: string | null;
  blocked_until: string | null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = (req.body || {}) as LoginBody;
  const email = (body.email || "").trim().toLowerCase();

  if (!email) {
    return res.status(400).json({ error: "Email is required" });
  }

  const db = getDb();
  if (db) {
    const { data, error } = await db
      .from("users")
      .select("id, email, password, tier, name, last_name, image, is_blocked, block_reason, blocked_until")
      .eq("email", email)
      .limit(1)
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: `Database query error: ${error.message}` });
    }

    if (!data) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const user = data as LoginRow;

    if (user.password === "oauth_google") {
      return res.status(401).json({
        error: "This account uses Google Sign-In. Please click 'Continue with Google'.",
      });
    }

    const matches =
      Boolean(user.password) && bcrypt.compareSync(body.password || "", user.password || "");

    if (!matches) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const blockedUntil = toMs(user.blocked_until);
    const isBlocked =
      Boolean(user.is_blocked) && (blockedUntil === null || blockedUntil > Date.now());

    if (isBlocked) {
      return res.status(403).json({
        error: user.block_reason?.trim() || "Your account has been suspended.",
      });
    }

    await db
      .from("users")
      .update({
        last_active_at: nowIso(),
        last_ip: extractClientIp(req),
        device_id: extractDeviceId(req, body.device_id),
        device_platform: extractDevicePlatform(req, body.device_platform),
        consent_status: body.consent_status?.trim() || null,
        updated_at: nowIso(),
      })
      .eq("id", user.id);

    const resolvedEmail = user.email || email;
    const tier = user.tier || "free";
    const lastName = user.last_name?.trim() || splitName(user.name)[1] || null;
    const token = createAuthToken(user.id, resolvedEmail, tier);

    setSessionCookies(req, res, {
      token,
      user: {
        id: user.id,
        email: resolvedEmail,
        tier,
        ...(lastName ? { lastName } : {}),
        ...(user.image ? { image: user.image } : {}),
      },
    });

    return res.status(200).json({
      token,
      user_id: user.id,
      email: resolvedEmail,
      tier,
      last_name: lastName,
      image: user.image || null,
    });
  }

  // Offline fallback (no database configured): keep local development usable.
  const userId = "offline-user-id";
  const tier = "free";
  const token = createAuthToken(userId, email, tier);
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
