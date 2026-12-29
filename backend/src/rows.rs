// Row mappers. Converts Supabase rows into API user and payment shapes.
use crate::auth::to_ms;
use crate::util::{field, js_str, nullable_str, num_json, truthy};
use serde_json::{Value, json};
use std::collections::HashMap;

// Pick the first non-null value from a list of column names.
fn pick<'a>(row: &'a Value, keys: &[&str]) -> &'a Value {
    for key in keys {
        let value = field(row, key);
        if !value.is_null() {
            return value;
        }
    }
    &Value::Null
}

// Map a users row to the admin user summary shape.
pub fn to_user_summary(row: &Value) -> Value {
    let mut first = nullable_str(field(row, "first_name"));
    let mut last = nullable_str(field(row, "last_name"));
    let name = nullable_str(field(row, "name"));

    if first.is_none() && last.is_none() {
        if let Some(raw) = &name {
            let mut parts = raw.trim().split_whitespace().peekable();
            first = parts.next().map(|s| s.to_string());
            let rest: Vec<&str> = parts.collect();
            last = if rest.is_empty() {
                None
            } else {
                Some(rest.join(" "))
            };
        }
    }

    let tier = {
        let t = js_str(field(row, "tier"));
        if t.is_empty() { "free".to_string() } else { t }
    };

    let last_active_at = to_ms(pick(
        row,
        &["last_active_at", "updated_at", "created_at"],
    ))
    .unwrap_or(0);

    json!({
        "id": js_str(field(row, "id")),
        "email": js_str(field(row, "email")),
        "name": name,
        "first_name": first,
        "last_name": last,
        "phone": nullable_str(field(row, "phone")),
        "tier": tier,
        "is_admin": truthy(field(row, "is_admin")),
        "is_blocked": truthy(field(row, "is_blocked")),
        "created_at": to_ms(field(row, "created_at")).unwrap_or(0),
        "updated_at": to_ms(field(row, "updated_at")).unwrap_or(0),
        "last_active_at": last_active_at,
        "last_ip": nullable_str(field(row, "last_ip")),
        "device_id": nullable_str(field(row, "device_id")),
        "blocked_until": to_ms(field(row, "blocked_until")),
        "multi_account_reasons": [],
        "multi_account_group": Value::Null,
    })
}

// Map a payments row to the admin payment shape.
pub fn to_payment_summary(row: &Value) -> Value {
    let currency = {
        let c = js_str(field(row, "currency"));
        if c.is_empty() { "BDT".to_string() } else { c }
    };
    let status = {
        let s = js_str(field(row, "status"));
        if s.is_empty() { "pending".to_string() } else { s }
    };

    json!({
        "id": js_str(field(row, "id")),
        "user_id": js_str(field(row, "user_id")),
        "user_email": js_str(field(row, "user_email")),
        "user_name": js_str(field(row, "user_name")),
        "pack": js_str(field(row, "pack")),
        "amount": num_json(field(row, "amount")),
        "currency": currency,
        "method": js_str(field(row, "method")),
        "sender_phone": nullable_str(field(row, "sender_phone")),
        "sender_email": js_str(field(row, "sender_email")),
        "transaction_id": nullable_str(field(row, "transaction_id")),
        "screenshot_url": nullable_str(field(row, "screenshot_url")),
        "status": status,
        "created_at": to_ms(field(row, "created_at")).unwrap_or(0),
        "approved_at": to_ms(field(row, "approved_at")),
    })
}

// Multi-account detection: normalize email, phone, and name.
fn normalize_email_base(email: &str) -> Option<String> {
    let lower = email.trim().to_lowercase();
    let at = lower.rfind('@')?;
    if at == 0 {
        return None;
    }
    let domain = &lower[at + 1..];
    let mut local = lower[..at].split('+').next().unwrap_or("").to_string();
    if domain == "gmail.com" || domain == "googlemail.com" {
        local = local.replace('.', "");
    }
    if local.is_empty() {
        return None;
    }
    let normalized_domain = if domain == "googlemail.com" {
        "gmail.com"
    } else {
        domain
    };
    Some(format!("{local}@{normalized_domain}"))
}

fn normalize_phone(phone: Option<&str>) -> Option<String> {
    let raw = phone?;
    let digits: String = raw.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() >= 6 {
        Some(digits)
    } else {
        None
    }
}

fn normalize_full_name(user: &Value) -> Option<String> {
    let first = nullable_str(field(user, "first_name"));
    let last = nullable_str(field(user, "last_name"));
    let combined = match (first, last) {
        (Some(f), Some(l)) => format!("{} {}", f.trim(), l.trim()),
        _ => js_str(field(user, "name")).trim().to_string(),
    };
    let clean = combined
        .split_whitespace()
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();
    if clean.chars().count() >= 3 && clean != "admin" {
        Some(clean)
    } else {
        None
    }
}

// Count one value across all users.
fn increment(map: &mut HashMap<String, usize>, key: Option<String>) {
    if let Some(key) = key {
        *map.entry(key).or_insert(0) += 1;
    }
}

fn trimmed(value: &Value) -> Option<String> {
    let s = js_str(value);
    let t = s.trim();
    if t.is_empty() {
        None
    } else {
        Some(t.to_string())
    }
}

/// Shared device/IP/phone/email/name detection for multi-account flagging.
pub fn annotate_multi_accounts(users: &mut [Value]) {
    let mut device_counts: HashMap<String, usize> = HashMap::new();
    let mut ip_counts: HashMap<String, usize> = HashMap::new();
    let mut phone_counts: HashMap<String, usize> = HashMap::new();
    let mut email_counts: HashMap<String, usize> = HashMap::new();
    let mut name_counts: HashMap<String, usize> = HashMap::new();

    // Pass 1: count each shared value.
    for user in users.iter() {
        increment(&mut device_counts, trimmed(field(user, "device_id")));
        increment(&mut ip_counts, trimmed(field(user, "last_ip")));
        increment(
            &mut phone_counts,
            normalize_phone(nullable_str(field(user, "phone")).as_deref()),
        );
        increment(
            &mut email_counts,
            normalize_email_base(&js_str(field(user, "email"))),
        );
        increment(&mut name_counts, normalize_full_name(user));
    }

    // Pass 2: flag users that share a value.
    for user in users.iter_mut() {
        let mut reasons: Vec<&'static str> = Vec::new();
        let mut group: Option<String> = None;

        if let Some(device) = trimmed(field(user, "device_id")) {
            if device_counts.get(&device).copied().unwrap_or(0) > 1 {
                reasons.push("Shared Device");
                if group.is_none() {
                    let short: String = device.chars().take(8).collect();
                    group = Some(format!("Device {short}"));
                }
            }
        }

        if let Some(ip) = trimmed(field(user, "last_ip")) {
            if ip_counts.get(&ip).copied().unwrap_or(0) > 1 {
                reasons.push("Shared IP");
                if group.is_none() {
                    group = Some(format!("IP {ip}"));
                }
            }
        }

        if let Some(phone) = normalize_phone(nullable_str(field(user, "phone")).as_deref()) {
            if phone_counts.get(&phone).copied().unwrap_or(0) > 1 {
                reasons.push("Shared Phone");
                if group.is_none() {
                    group = Some(format!("Phone {phone}"));
                }
            }
        }

        let email_base = normalize_email_base(&js_str(field(user, "email")));
        if let Some(base) = &email_base {
            if email_counts.get(base).copied().unwrap_or(0) > 1 {
                reasons.push("Email Alias");
                if group.is_none() {
                    group = Some(format!("Email {base}"));
                }
            }
        }

        if let Some(name) = normalize_full_name(user) {
            if name_counts.get(&name).copied().unwrap_or(0) > 1 {
                reasons.push("Matching Name");
                if group.is_none() {
                    group = Some(format!("Name {name}"));
                }
            }
        }

        if let Some(obj) = user.as_object_mut() {
            obj.insert("multi_account_reasons".to_string(), json!(reasons));
            obj.insert(
                "multi_account_group".to_string(),
                match group {
                    Some(g) => Value::String(g),
                    None => Value::Null,
                },
            );
        }
    }
}
