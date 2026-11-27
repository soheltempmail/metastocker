import type { NextApiRequest, NextApiResponse } from "next";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { createAuthToken } from "@/lib/server/jwt";
import {
  extractClientIp,
  extractDeviceId,
  extractDevicePlatform,
  setSessionCookies,
  splitName,
} from "@/lib/server/auth";
import { getDb } from "@/lib/server/supabaseAdmin";

interface RegisterBody {
  email?: string;
  password?: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  device_id?: string;
  device_platform?: string;
  consent_status?: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = (req.body || {}) as RegisterBody;
  const email = (body.email || "").trim().toLowerCase();

  if (!email || !email.includes("@")) {
    return res.status(400).json({ error: "Valid email is required" });
  }
  if (!body.password || body.password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters" });
  }

  const cleanedName = body.name?.trim() || null;
  const [derivedFirst, derivedLast] = splitName(cleanedName);
  const firstName = body.first_name?.trim() || derivedFirst;
  const lastName = body.last_name?.trim() || derivedLast;
  const phone = body.phone?.trim() || null;
  const tier = "free";
  const userId = randomUUID();

  const passwordHash = await bcrypt.hash(body.password, 10);

  const db = getDb();
  if (db) {
    const { data: existing, error: lookupError } = await db
      .from("users")
      .select("id")
      .eq("email", email)
      .limit(1)
      .maybeSingle();

    if (lookupError) {
      return res.status(500).json({ error: `Database error: ${lookupError.message}` });
    }
    if (existing) {
      return res.status(409).json({ error: "User with this email already exists" });
    }

    const now = new Date().toISOString();
    const { error: insertError } = await db.from("users").insert({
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
      consent_status: body.consent_status?.trim() || "Granted",
      device_platform: extractDevicePlatform(req, body.device_platform),
      created_at: now,
      updated_at: now,
    });

    if (insertError) {
      if (insertError.code === "23505") {
        return res.status(409).json({ error: "User with this email already exists" });
      }
      return res.status(500).json({ error: `Failed to create user: ${insertError.message}` });
    }
  }

  const token = createAuthToken(userId, email, tier);
  setSessionCookies(req, res, {
    token,
    user: {
      id: userId,
      email,
      tier,
      ...(lastName ? { lastName } : {}),
    },
  });

  return res.status(200).json({
    token,
    user_id: userId,
    email,
    tier,
    last_name: lastName,
  });
}
