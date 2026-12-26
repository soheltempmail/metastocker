import type { NextApiRequest, NextApiResponse } from "next";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuthClaims } from "@/lib/server/jwt";
import { getClaims } from "@/lib/server/auth";
import { getDb, nowIso } from "@/lib/server/supabaseAdmin";

interface SaveKeyBody {
  provider?: string;
  key?: string;
  gmail?: string;
}

interface SyncKeyInput {
  id?: string;
  provider?: string;
  key?: string;
  gmail?: string;
}

interface SyncKeysBody {
  keys?: SyncKeyInput[];
}

interface ApiKeyRow {
  id: string;
  provider: string;
  key: string;
  gmail: string | null;
  created_at: string | null;
  updated_at: string | null;
}

function normalizePair(provider: string, key: string): string {
  return `${provider.trim().toLowerCase()}::${key.trim()}`;
}

function formatRow(row: ApiKeyRow) {
  return {
    id: row.id,
    provider: row.provider,
    key: row.key,
    gmail: row.gmail ?? "",
    created_at: row.created_at || "",
    updated_at: row.updated_at || "",
  };
}

/**
 * Resolve the authoritative public.users.id for the authenticated claims.
 * Falls back to email lookup when a JWT holds a stale user_id (e.g. after a DB migration).
 */
async function resolveUserId(db: SupabaseClient, claims: AuthClaims): Promise<string | null> {
  const { data: byId } = await db
    .from("users")
    .select("id")
    .eq("id", claims.sub)
    .limit(1)
    .maybeSingle();

  if (byId) return (byId as { id: string }).id;

  const email = claims.email?.trim().toLowerCase();
  if (email) {
    const { data: byEmail } = await db
      .from("users")
      .select("id")
      .eq("email", email)
      .limit(1)
      .maybeSingle();

    if (byEmail) return (byEmail as { id: string }).id;
  }

  return null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const claims = getClaims(req);
  if (!claims) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const db = getDb();

  if (req.method === "GET") {
    if (!db) {
      return res.status(503).json({ error: "Database is not configured" });
    }

    const userId = await resolveUserId(db, claims);
    if (!userId) {
      return res.status(401).json({
        error: "Account not found in database. Please sign out and sign in again.",
      });
    }

    const { data, error } = await db
      .from("api_keys")
      .select("id, provider, key, gmail, created_at, updated_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });

    if (error) {
      return res.status(500).json({ error: `Database error: ${error.message}` });
    }

    return res.status(200).json(((data || []) as ApiKeyRow[]).map(formatRow));
  }

  if (req.method === "PUT") {
    if (!db) {
      return res.status(503).json({ error: "Database is not configured" });
    }

    const userId = await resolveUserId(db, claims);
    if (!userId) {
      return res.status(401).json({
        error: "Account not found in database. Please sign out and sign in again.",
      });
    }

    const body = (req.body || {}) as SyncKeysBody;
    const incomingRaw = Array.isArray(body.keys) ? body.keys : [];

    // Deduplicate incoming keys by provider + trimmed key value
    const incomingMap = new Map<string, { id?: string; provider: string; key: string; gmail: string | null }>();
    for (const item of incomingRaw) {
      const provider = typeof item?.provider === "string" ? item.provider.trim() : "";
      const key = typeof item?.key === "string" ? item.key.trim() : "";
      if (!provider || !key) continue;
      const gmail = typeof item?.gmail === "string" && item.gmail.trim() ? item.gmail.trim() : null;
      const pair = normalizePair(provider, key);
      if (!incomingMap.has(pair)) {
        incomingMap.set(pair, {
          id: typeof item?.id === "string" && item.id.trim() ? item.id.trim() : undefined,
          provider,
          key,
          gmail,
        });
      }
    }

    // Fetch existing keys for this user
    const { data: existingData, error: fetchError } = await db
      .from("api_keys")
      .select("id, provider, key, gmail, created_at, updated_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });

    if (fetchError) {
      return res.status(500).json({ error: `Database error: ${fetchError.message}` });
    }

    const existingRows = (existingData || []) as ApiKeyRow[];
    const existingByPair = new Map<string, ApiKeyRow>();
    for (const row of existingRows) {
      existingByPair.set(normalizePair(row.provider, row.key), row);
    }

    const now = nowIso();
    const toInsert: Array<{
      id: string;
      user_id: string;
      provider: string;
      key: string;
      gmail: string | null;
      created_at: string;
      updated_at: string;
    }> = [];
    const toUpdate: Array<{ id: string; gmail: string | null }> = [];

    let pulled = 0;
    for (const [pair, row] of existingByPair.entries()) {
      const local = incomingMap.get(pair);
      if (!local) {
        pulled++;
      } else if (local.gmail !== null && local.gmail !== (row.gmail ?? null)) {
        toUpdate.push({ id: row.id, gmail: local.gmail });
      }
    }

    for (const [pair, item] of incomingMap.entries()) {
      if (!existingByPair.has(pair)) {
        toInsert.push({
          // Always generate a fresh PK so edited keys or reused local/backup IDs never collide with api_keys_pkey
          id: randomUUID(),
          user_id: userId,
          provider: item.provider,
          key: item.key,
          gmail: item.gmail,
          created_at: now,
          updated_at: now,
        });
      }
    }

    if (toInsert.length > 0) {
      const { error: insertError } = await db.from("api_keys").insert(toInsert);
      if (insertError) {
        return res.status(500).json({ error: `Database error: ${insertError.message}` });
      }
    }

    for (const patch of toUpdate) {
      const { error: updateError } = await db
        .from("api_keys")
        .update({ gmail: patch.gmail, updated_at: now })
        .eq("id", patch.id)
        .eq("user_id", userId);
      if (updateError) {
        return res.status(500).json({ error: `Database error: ${updateError.message}` });
      }
    }

    // Re-fetch authoritative list after sync
    const { data: finalData, error: finalError } = await db
      .from("api_keys")
      .select("id, provider, key, gmail, created_at, updated_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });

    if (finalError) {
      return res.status(500).json({ error: `Database error: ${finalError.message}` });
    }

    return res.status(200).json({
      keys: ((finalData || []) as ApiKeyRow[]).map(formatRow),
      uploaded: toInsert.length,
      pulled,
      updated: toUpdate.length,
      syncedAt: Date.now(),
    });
  }

  if (req.method === "POST") {
    const body = (req.body || {}) as SaveKeyBody;
    const provider = body.provider?.trim();
    const key = body.key?.trim();
    const gmail = body.gmail?.trim() || null;

    if (!provider || !key) {
      return res.status(400).json({ error: "Provider and key are required" });
    }

    const now = nowIso();

    if (db) {
      const userId = await resolveUserId(db, claims);
      if (!userId) {
        return res.status(401).json({
          error: "Account not found in database. Please sign out and sign in again.",
        });
      }

      // Avoid inserting duplicates for the same user/provider/key
      const { data: existing, error: checkError } = await db
        .from("api_keys")
        .select("id, provider, key, gmail, created_at, updated_at")
        .eq("user_id", userId)
        .eq("provider", provider)
        .eq("key", key)
        .maybeSingle();

      if (checkError) {
        return res.status(500).json({ error: `Database error: ${checkError.message}` });
      }

      if (existing) {
        const row = existing as ApiKeyRow;
        if (gmail !== null && gmail !== (row.gmail ?? null)) {
          await db
            .from("api_keys")
            .update({ gmail, updated_at: now })
            .eq("id", row.id)
            .eq("user_id", userId);
        }
        return res.status(200).json(formatRow({ ...row, gmail: gmail ?? row.gmail, updated_at: now }));
      }

      const keyId = randomUUID();
      const { error } = await db.from("api_keys").insert({
        id: keyId,
        user_id: userId,
        provider,
        key,
        gmail,
        created_at: now,
        updated_at: now,
      });

      if (error) {
        return res.status(500).json({ error: `Database error: ${error.message}` });
      }

      return res.status(200).json({
        id: keyId,
        provider,
        key,
        gmail: gmail ?? "",
        created_at: now,
        updated_at: now,
      });
    }

    return res.status(503).json({ error: "Database is not configured" });
  }

  res.setHeader("Allow", "GET, POST, PUT");
  return res.status(405).json({ error: "Method not allowed" });
}
