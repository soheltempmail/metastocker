import type { NextApiRequest, NextApiResponse } from "next";
import { createAuthToken } from "@/lib/server/jwt";
import {
  extractClientIp,
  extractDeviceId,
  extractDevicePlatform,
  setSessionCookies,
  splitName,
} from "@/lib/server/auth";
import { getDb, nowIso } from "@/lib/server/supabaseAdmin";

interface GoogleTokenResponse {
  access_token?: string;
}

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
}

function firstValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

function resolveRedirectUri(req: NextApiRequest): string {
  const forwardedHost = firstValue(req.headers["x-forwarded-host"]);
  const rawHost = forwardedHost || req.headers.host || "localhost:3000";
  const host = rawHost.startsWith("127.0.0.1:") ? "localhost:3000" : rawHost;
  const proto =
    firstValue(req.headers["x-forwarded-proto"]) ||
    (host.includes("localhost") || host.includes("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}/api/auth/callback/google`;
}

function wantsJson(req: NextApiRequest): boolean {
  return (req.headers.accept || "").includes("application/json");
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const errorParam = firstValue(req.query.error);
  if (errorParam) {
    return res.redirect(302, `/login?error=${encodeURIComponent(errorParam)}`);
  }

  const code = firstValue(req.query.code)?.trim();
  if (!code) {
    return res.status(400).json({ error: "Missing authorization code from Google" });
  }

  const clientId =
    process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return res.redirect(
      302,
      `/login?error=${encodeURIComponent("Google Sign-In is not configured on the server")}`
    );
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: resolveRedirectUri(req),
        grant_type: "authorization_code",
      }).toString(),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      return res.redirect(
        302,
        `/login?error=${encodeURIComponent(`Google token error: ${errText}`)}`
      );
    }

    const tokenData = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenData.access_token) {
      return res.redirect(
        302,
        `/login?error=${encodeURIComponent("Google did not return an access token")}`
      );
    }

    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userInfoRes.ok) {
      return res.redirect(
        302,
        `/login?error=${encodeURIComponent("Failed to fetch Google profile")}`
      );
    }

    const userInfo = (await userInfoRes.json()) as GoogleUserInfo;
    const email = (userInfo.email || "").toLowerCase();
    if (!email) {
      return res.redirect(
        302,
        `/login?error=${encodeURIComponent("No email address was returned by Google")}`
      );
    }

    let userId = `google-${userInfo.sub || Date.now()}`;
    let tier = "free";
    let lastName = userInfo.family_name?.trim() || splitName(userInfo.name)[1] || "";
    let image = userInfo.picture?.trim() || "";

    const db = getDb();
    if (db) {
      const { data: existing } = await db
        .from("users")
        .select("id, name, first_name, last_name, image, tier")
        .eq("email", email)
        .limit(1)
        .maybeSingle();

      if (existing) {
        const row = existing as {
          id: string;
          name: string | null;
          first_name: string | null;
          last_name: string | null;
          image: string | null;
          tier: string | null;
        };
        userId = row.id;
        tier = row.tier || "free";
        lastName = row.last_name?.trim() || splitName(row.name)[1] || lastName;
        image = row.image?.trim() || image;

        const update: Record<string, unknown> = {
          last_active_at: nowIso(),
          updated_at: nowIso(),
        };
        const ip = extractClientIp(req);
        const deviceId = extractDeviceId(req);
        const devicePlatform = extractDevicePlatform(req);
        if (ip) update.last_ip = ip;
        if (deviceId) update.device_id = deviceId;
        if (devicePlatform) update.device_platform = devicePlatform;
        if (!row.name && userInfo.name) update.name = userInfo.name;
        if (!row.first_name && userInfo.given_name) update.first_name = userInfo.given_name;
        if (!row.last_name && userInfo.family_name) update.last_name = userInfo.family_name;
        if (!row.image && userInfo.picture) update.image = userInfo.picture;

        await db.from("users").update(update).eq("id", userId);
      } else {
        const now = nowIso();
        const { error: insertError } = await db.from("users").insert({
          id: userId,
          email,
          password: "oauth_google",
          name: userInfo.name || null,
          first_name: userInfo.given_name || null,
          last_name: userInfo.family_name || null,
          image: userInfo.picture || null,
          tier,
          last_active_at: now,
          last_ip: extractClientIp(req),
          device_id: extractDeviceId(req),
          device_platform: extractDevicePlatform(req),
          consent_status: "Granted",
          created_at: now,
          updated_at: now,
        });

        // A concurrent sign-in may have created the row; fall back to it.
        if (insertError) {
          const { data: raced } = await db
            .from("users")
            .select("id, tier")
            .eq("email", email)
            .limit(1)
            .maybeSingle();
          if (raced) {
            const row = raced as { id: string; tier: string | null };
            userId = row.id;
            tier = row.tier || "free";
          }
        }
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
        ...(image ? { image } : {}),
      },
    });

    if (wantsJson(req)) {
      return res.status(200).json({
        token,
        email,
        user_id: userId,
        tier,
        last_name: lastName || null,
        image: image || null,
      });
    }

    return res.redirect(
      302,
      `/generator?token=${encodeURIComponent(token)}&email=${encodeURIComponent(
        email
      )}&user_id=${encodeURIComponent(userId)}&tier=${encodeURIComponent(tier)}${
        lastName ? `&last_name=${encodeURIComponent(lastName)}` : ""
      }${image ? `&image=${encodeURIComponent(image)}` : ""}`
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Authentication error";
    return res.redirect(302, `/login?error=${encodeURIComponent(message)}`);
  }
}
