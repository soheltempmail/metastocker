import type { SupabaseClient } from "@supabase/supabase-js";
import { toMs } from "./auth";
import { toPaymentSummary, toUserSummary, type AdminPaymentSummary, type DbRow } from "./rows";

export interface AdminUserDetails {
  id: string;
  email: string;
  name: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  image: string | null;
  division: string | null;
  city: string | null;
  address: string | null;
  tier: string;
  tier_expires_at: number | null;
  email_verified: number | null;
  is_admin: boolean;
  is_blocked: boolean;
  block_reason: string | null;
  block_days: number | null;
  blocked_until: number | null;
  has_seen_pro_modal: boolean;
  has_seen_free_modal: boolean;
  last_ip: string | null;
  device_id: string | null;
  consent_status: string | null;
  device_platform: string | null;
  last_active_at: number;
  created_at: number;
  updated_at: number;
  total_payments: number;
  total_spend: number;
  spend_currency: string;
  total_usage: number;
  daily_tokens_used: number;
  payments: AdminPaymentSummary[];
}

function nullableStr(value: unknown): string | null {
  return value == null || value === "" ? null : String(value);
}

export async function fetchUserDetails(
  db: SupabaseClient,
  userId: string
): Promise<AdminUserDetails | null> {
  const { data, error } = await db
    .from("users")
    .select("*")
    .eq("id", userId)
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const summary = toUserSummary(data as DbRow);
  const row = data as DbRow;

  const { data: paymentRows } = await db
    .from("payments")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  const payments = ((paymentRows || []) as DbRow[]).map(toPaymentSummary);

  const totalSpend = payments
    .filter((payment) => payment.status.toLowerCase() === "approved")
    .reduce((sum, payment) => sum + payment.amount, 0);

  const dailyTokensUsed = Number(row.daily_tokens_used ?? 0);
  const totalUsage = Math.max(Number(row.total_usage ?? 0), dailyTokensUsed);

  return {
    id: summary.id,
    email: summary.email,
    name: nullableStr(row.name),
    first_name: summary.first_name,
    last_name: summary.last_name,
    phone: summary.phone,
    image: nullableStr(row.image),
    division: nullableStr(row.division),
    city: nullableStr(row.city),
    address: nullableStr(row.address),
    tier: summary.tier,
    tier_expires_at: toMs(row.tier_expires_at),
    email_verified: toMs(row.email_verified),
    is_admin: Boolean(row.is_admin),
    is_blocked: Boolean(row.is_blocked),
    block_reason: nullableStr(row.block_reason),
    block_days: row.block_days == null ? null : Number(row.block_days),
    blocked_until: toMs(row.blocked_until),
    has_seen_pro_modal: Boolean(row.has_seen_pro_modal),
    has_seen_free_modal: row.has_seen_free_modal == null ? true : Boolean(row.has_seen_free_modal),
    last_ip: nullableStr(row.last_ip),
    device_id: nullableStr(row.device_id),
    consent_status: nullableStr(row.consent_status),
    device_platform: nullableStr(row.device_platform),
    last_active_at: summary.last_active_at,
    created_at: summary.created_at,
    updated_at: summary.updated_at,
    total_payments: payments.length,
    total_spend: totalSpend,
    spend_currency: payments[0]?.currency || "BDT",
    total_usage: totalUsage,
    daily_tokens_used: dailyTokensUsed,
    payments,
  };
}
