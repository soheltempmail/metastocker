import type { NextApiRequest, NextApiResponse } from "next";
import {
  clearOAuthStateCookie,
  createAuthToken,
  extractClientIp,
  extractDeviceId,
  extractDevicePlatform,
  isSupabaseConfigured,
  OAUTH_STATE_COOKIE_NAME,
  pgNowIso,
  readCookie,
  readHeader,
  resolveGoogleRedirectUri,
  setSessionCookies,
  splitName,
  supabaseGetOne,
  supabaseInsert,
  supabaseUpdate,
} from "@/lib/server/auth";

interface ExistingGoogleUser {
  id: string;
  name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  image?: string | null;
  tier?: string | null;
}

function redirectWithError(res: NextApiResponse, message: string) {
  return res.redirect(302, `/login?error=${encodeURIComponent(message)}`);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  clearOAuthStateCookie(req, res);

  try {
    const stateCookie = readCookie(req, OAUTH_STATE_COOKIE_NAME);
    const stateQuery = typeof req.query.state === "string" ? req.query.state.trim() : "";
    if (!stateCookie || !stateQuery || stateCookie !== stateQuery) {
      return redirectWithError(res, "Invalid OAuth state. Please try again.");
    }

    const oauthError = typeof req.query.error === "string" ? req.query.error.trim() : "";
    if (oauthError) {
      return redirectWithError(res, oauthError);
    }

    const code = typeof req.query.code === "string" ? req.query.code.trim() : "";
    if (!code) {
      return res.status(400).json({ error: "Missing authorization code from Google" });
    }

    const clientId =
      process.env.GOOGLE_CLIENT_ID?.trim() ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ||
      "";
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
    if (!clientId || !clientSecret) {
      return redirectWithError(res, "Google Sign-In is not configured on the server");
    }

    const redirectUri = resolveGoogleRedirectUri(req);

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text().catch(() => "");
      return redirectWithError(res, `Google token error: ${errText}`);
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return redirectWithError(res, "Google did not return an access token");
    }

    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userInfoRes.ok) {
      return redirectWithError(res, "Failed to fetch Google profile");
    }

    const userInfo = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      given_name?: string;
      family_name?: string;
      picture?: string;
    };

    if (!userInfo.email_verified) {
      return redirectWithError(res, "Google email is not verified");
    }

    const email = (userInfo.email || "").trim().toLowerCase();
    if (!email) {
      return redirectWithError(res, "No email address was returned by Google");
    }

    const infoName = userInfo.name?.trim() || null;
    const infoGiven = userInfo.given_name?.trim() || null;
    const infoFamily = userInfo.family_name?.trim() || null;
    const infoPicture = userInfo.picture?.trim() || null;

    let userId = `google-${userInfo.sub || Date.now()}`;
    let tier = "free";
    let lastName = infoFamily || splitName(infoName).lastName || "";
    let image = infoPicture || "";

    if (isSupabaseConfigured()) {
      const existing = await supabaseGetOne<ExistingGoogleUser>(
        "users",
        `select=id,name,first_name,last_name,image,tier&email=eq.${encodeURIComponent(email)}&limit=1`
      ).catch(() => null);

      const ip = extractClientIp(req);
      const deviceId = extractDeviceId(req);
      const devicePlatform = extractDevicePlatform(req);
      const now = pgNowIso();

      if (existing) {
        userId = existing.id;
        tier = existing.tier?.trim() || "free";
        lastName = existing.last_name?.trim() || splitName(existing.name).lastName || lastName;
        image = existing.image?.trim() || image;

        const patch: Record<string, unknown> = {
          last_active_at: now,
          updated_at: now,
        };
        if (ip) patch.last_ip = ip;
        if (deviceId) patch.device_id = deviceId;
        if (devicePlatform) patch.device_platform = devicePlatform;
        if (!existing.name && infoName) patch.name = infoName;
        if (!existing.first_name && infoGiven) patch.first_name = infoGiven;
        if (!existing.last_name && infoFamily) patch.last_name = infoFamily;
        if (!existing.image && infoPicture) patch.image = infoPicture;

        void supabaseUpdate("users", `id=eq.${encodeURIComponent(userId)}`, patch).catch(() => {});
      } else {
        try {
          await supabaseInsert("users", {
            id: userId,
            email,
            password: "oauth_google",
            name: infoName,
            first_name: infoGiven,
            last_name: infoFamily,
            image: infoPicture,
            tier,
            last_active_at: now,
            last_ip: ip,
            device_id: deviceId,
            device_platform: devicePlatform,
            consent_status: "Granted",
            created_at: now,
            updated_at: now,
          });
        } catch {
          const raced = await supabaseGetOne<{ id: string; tier?: string | null }>(
            "users",
            `select=id,tier&email=eq.${encodeURIComponent(email)}&limit=1`
          ).catch(() => null);
          if (raced) {
            userId = raced.id;
            tier = raced.tier?.trim() || "free";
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
        lastName: lastName || null,
        image: image || null,
      },
    });

    const accept = readHeader(req, "accept") || "";
    if (accept.includes("application/json")) {
      return res.status(200).json({
        token,
        email,
        user_id: userId,
        tier,
        last_name: lastName || null,
        image: image || null,
      });
    }

    return res.redirect(302, "/metadata");
  } catch (err) {
    return redirectWithError(res, err instanceof Error ? err.message : "Authentication failed");
  }
}
