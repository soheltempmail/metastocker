import type { NextApiRequest, NextApiResponse } from "next";
import bcrypt from "bcryptjs";
import { createAuthToken } from "@/lib/server/jwt";
import { getDb } from "@/lib/server/supabaseAdmin";

interface AdminLoginBody {
  username?: string;
  password?: string;
}

interface AdminRow {
  id: string;
  username: string;
  password: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const body = (req.body || {}) as AdminLoginBody;
  const username = (body.username || "").trim();
  const password = body.password || "";

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required" });
  }

  const db = getDb();
  if (db) {
    const { data } = await db
      .from("admins")
      .select("id, username, password")
      .ilike("username", username)
      .limit(1)
      .maybeSingle();

    if (data) {
      const admin = data as AdminRow;
      if (bcrypt.compareSync(password, admin.password)) {
        return res.status(200).json({
          token: createAuthToken(admin.id, admin.username, "admin"),
          admin_id: admin.id,
          username: admin.username,
          role: "admin",
        });
      }
      return res.status(401).json({ error: "Invalid admin username or password" });
    }
  }

  // Fallback only when no admin row matches: an exact configured credential.
  const envUsername = (process.env.ADMIN_USERNAME || "Admin").trim();
  const envPassword = process.env.ADMIN_PASSWORD || "";

  if (
    envPassword &&
    username.toLowerCase() === envUsername.toLowerCase() &&
    password === envPassword
  ) {
    return res.status(200).json({
      token: createAuthToken("admin-env", envUsername, "admin"),
      admin_id: "admin-env",
      username: envUsername,
      role: "admin",
    });
  }

  return res.status(401).json({ error: "Invalid admin username or password" });
}
