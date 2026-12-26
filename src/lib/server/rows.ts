import { toMs } from "./auth";

export type DbRow = Record<string, unknown>;

export interface AdminUserSummary {
  id: string;
  email: string;
  name: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  tier: string;
  is_admin: boolean;
  is_blocked: boolean;
  created_at: number;
  updated_at: number;
  last_active_at: number;
  last_ip: string | null;
  device_id: string | null;
  blocked_until: number | null;
  multi_account_reasons: string[];
  multi_account_group: string | null;
}

export interface AdminPaymentSummary {
  id: string;
  user_id: string;
  user_email: string;
  user_name: string;
  pack: string;
  amount: number;
  currency: string;
  method: string;
  sender_phone: string | null;
  sender_email: string;
  transaction_id: string | null;
  screenshot_url: string | null;
  status: string;
  created_at: number;
  approved_at: number | null;
}

function str(value: unknown): string {
  return value == null ? "" : String(value);
}

function nullableStr(value: unknown): string | null {
  return value == null || value === "" ? null : String(value);
}

export function toUserSummary(row: DbRow): AdminUserSummary {
  let first = nullableStr(row.first_name);
  let last = nullableStr(row.last_name);

  if (!first && !last) {
    const raw = nullableStr(row.name);
    if (raw) {
      const parts = raw.trim().split(/\s+/);
      first = parts[0] || null;
      last = parts.slice(1).join(" ") || null;
    }
  }

  return {
    id: str(row.id),
    email: str(row.email),
    name: nullableStr(row.name),
    first_name: first,
    last_name: last,
    phone: nullableStr(row.phone),
    tier: str(row.tier) || "free",
    is_admin: Boolean(row.is_admin),
    is_blocked: Boolean(row.is_blocked),
    created_at: toMs(row.created_at) ?? 0,
    updated_at: toMs(row.updated_at) ?? 0,
    last_active_at: toMs(row.last_active_at ?? row.updated_at ?? row.created_at) ?? 0,
    last_ip: nullableStr(row.last_ip),
    device_id: nullableStr(row.device_id),
    blocked_until: toMs(row.blocked_until),
    multi_account_reasons: [],
    multi_account_group: null,
  };
}

export function toPaymentSummary(row: DbRow): AdminPaymentSummary {
  return {
    id: str(row.id),
    user_id: str(row.user_id),
    user_email: str(row.user_email),
    user_name: str(row.user_name),
    pack: str(row.pack),
    amount: Number(row.amount ?? 0),
    currency: str(row.currency) || "BDT",
    method: str(row.method),
    sender_phone: nullableStr(row.sender_phone),
    sender_email: str(row.sender_email),
    transaction_id: nullableStr(row.transaction_id),
    screenshot_url: nullableStr(row.screenshot_url),
    status: str(row.status) || "pending",
    created_at: toMs(row.created_at) ?? 0,
    approved_at: toMs(row.approved_at),
  };
}

function normalizeEmailBase(email: string): string | null {
  const lower = email.trim().toLowerCase();
  const at = lower.lastIndexOf("@");
  if (at <= 0) return null;
  const domain = lower.slice(at + 1);
  let local = lower.slice(0, at).split("+")[0];
  if (domain === "gmail.com" || domain === "googlemail.com") {
    local = local.replace(/\./g, "");
  }
  if (!local) return null;
  return `${local}@${domain === "googlemail.com" ? "gmail.com" : domain}`;
}

function normalizePhone(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 6 ? digits : null;
}

function normalizeFullName(user: AdminUserSummary): string | null {
  const combined =
    user.first_name && user.last_name
      ? `${user.first_name.trim()} ${user.last_name.trim()}`
      : (user.name || "").trim();
  const clean = combined.split(/\s+/).filter(Boolean).join(" ").toLowerCase();
  return clean.length >= 3 && clean !== "admin" ? clean : null;
}

function increment(map: Map<string, number>, key: string | null): void {
  if (!key) return;
  map.set(key, (map.get(key) || 0) + 1);
}

/** Shared device/IP/phone/email/name detection for multi-account flagging. */
export function annotateMultiAccounts(users: AdminUserSummary[]): void {
  const deviceCounts = new Map<string, number>();
  const ipCounts = new Map<string, number>();
  const phoneCounts = new Map<string, number>();
  const emailCounts = new Map<string, number>();
  const nameCounts = new Map<string, number>();

  for (const user of users) {
    increment(deviceCounts, user.device_id?.trim() || null);
    increment(ipCounts, user.last_ip?.trim() || null);
    increment(phoneCounts, normalizePhone(user.phone));
    increment(emailCounts, normalizeEmailBase(user.email));
    increment(nameCounts, normalizeFullName(user));
  }

  for (const user of users) {
    const reasons: string[] = [];
    let group: string | null = null;
    const setGroup = (value: string) => {
      if (!group) group = value;
    };

    const device = user.device_id?.trim();
    if (device && (deviceCounts.get(device) || 0) > 1) {
      reasons.push("Shared Device");
      setGroup(`Device ${device.slice(0, 8)}`);
    }

    const ip = user.last_ip?.trim();
    if (ip && (ipCounts.get(ip) || 0) > 1) {
      reasons.push("Shared IP");
      setGroup(`IP ${ip}`);
    }

    const phone = normalizePhone(user.phone);
    if (phone && (phoneCounts.get(phone) || 0) > 1) {
      reasons.push("Shared Phone");
      setGroup(`Phone ${phone}`);
    }

    const emailBase = normalizeEmailBase(user.email);
    if (emailBase && (emailCounts.get(emailBase) || 0) > 1) {
      reasons.push("Email Alias");
      setGroup(`Email ${emailBase}`);
    }

    const name = normalizeFullName(user);
    if (name && (nameCounts.get(name) || 0) > 1) {
      reasons.push("Matching Name");
      setGroup(`Name ${name}`);
    }

    user.multi_account_reasons = reasons;
    user.multi_account_group = group;
  }
}
