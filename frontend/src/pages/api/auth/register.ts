import crypto from "crypto";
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
  supabaseInsert,
  type PgError,
} from "@/lib/server/auth";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = (typeof req.body === "object" && req.body ? req.body : {}) as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !email.includes("@")) {
    return res.status(400).json({ error: "Valid email is required" });
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  }

  const cleanedName = typeof body.name === "string" && body.name.trim() ? body.name.trim() : null;
  const derived = splitName(cleanedName);
  const firstName =
    typeof body.first_name === "string" && body.first_name.trim()
      ? body.first_name.trim()
      : derived.firstName;
  const lastName =
    typeof body.last_name === "string" && body.last_name.trim()
      ? body.last_name.trim()
      : derived.lastName;
  const phone = typeof body.phone === "string" && body.phone.trim() ? body.phone.trim() : null;
  const consent =
    typeof body.consent_status === "string" && body.consent_status.trim()
      ? body.consent_status.trim()
      : "Granted";
  const tier = "free";
  const userId = crypto.randomUUID();
  const passwordHash = bcrypt.hashSync(password, 10);

  if (isSupabaseConfigured()) {
    try {
      const existing = await supabaseGetOne(
        "users",
        `select=id&email=eq.${encodeURIComponent(email)}&limit=1`
      );
      if (existing) {
        return res.status(409).json({ error: "User with this email already exists" });
      }
    } catch (err) {
      const message = err && typeof err === "object" && "message" in err ? String((err as PgError).message) : "Database error";
      return res.status(500).json({ error: `Database error: ${message}` });
    }

    const now = pgNowIso();
    try {
      await supabaseInsert("users", {
        id: userId,
        email,
        password: passwordHash,
        name: cleanedName,
        first_name: firstName,
        last_name: lastName,
        phone,
        tier,
        last_active_at: now,
        last_ip: extractClientIp(req),
        device_id: extractDeviceId(req, body.device_id),
        consent_status: consent,
        device_platform: extractDevicePlatform(req, body.device_platform),
        created_at: now,
        updated_at: now,
      });
    } catch (err) {
      const pgErr = err as PgError;
      if (pgErr?.code === "23505") {
        return res.status(409).json({ error: "User with this email already exists" });
      }
      return res.status(500).json({ error: `Failed to create user: ${pgErr?.message || "Database error"}` });
    }
  }

  let token: string;
  try {
    token = createAuthToken(userId, email, tier);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : "JWT signing failed" });
  }

  setSessionCookies(req, res, {
    token,
    user: { id: userId, email, tier, lastName },
  });

  return res.status(200).json({
    token,
    user_id: userId,
    email,
    tier,
    last_name: lastName,
  });
}
