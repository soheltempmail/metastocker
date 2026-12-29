// User API routes. Profile, tier limits, token quota, API keys, and account state.
use crate::auth::{get_claims, to_ms};
use crate::jwt::AuthClaims;
use crate::rate_limit;
use crate::response::{
    body_json, error, json, method_not_allowed, with_header, with_set_cookies, Resp,
};
use crate::supabase;
use crate::tier_limits::{normalize_tier, resolve_daily_limit, resolve_tier_limits};
use crate::token_quota::{
    build_quota_response, create_quota_claims, quota_cookie, read_quota_jwt, sign_quota, today_utc,
    verify_quota_jwt, TokenQuotaClaims,
};
use crate::util::{body_str, field, js_number, js_str, nullable_str};
use axum::body::Bytes;
use axum::extract::Query;
use axum::http::{HeaderMap, Method};
use serde_json::{Value, json as j};
use std::collections::HashMap;

// GET /api/user/profile: account info for the signed-in user.
pub async fn profile(method: Method, headers: HeaderMap) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }

    let claims = get_claims(&headers);
    let user_id = claims
        .as_ref()
        .map(|c| c.sub.clone())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "guest-user".to_string());

    if supabase::is_configured() {
        let query = format!(
            "select=id,email,tier,created_at&id=eq.{}&limit=1",
            supabase::encode(&user_id)
        );
        if let Ok(Some(row)) = supabase::get_one("users", &query).await {
            let email = js_str(field(&row, "email"));
            let tier = {
                let t = js_str(field(&row, "tier"));
                if t.is_empty() { "free".to_string() } else { t }
            };
            return json(
                200,
                &j!({
                    "user_id": js_str(field(&row, "id")),
                    "email": email,
                    "tier": tier,
                    "created_at": to_ms(field(&row, "created_at")).unwrap_or(0),
                }),
            );
        }
    }

    json(
        200,
        &j!({
            "user_id": user_id,
            "email": "user@taggen.local",
            "tier": "free",
            "created_at": 0,
        }),
    )
}

// GET /api/user/tier-limits: plan limits for the user's tier.
pub async fn tier_limits(
    method: Method,
    Query(query): Query<HashMap<String, String>>,
) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }

    let requested = query.get("tier").map(|s| s.as_str());
    let tier = normalize_tier(requested);
    let limits = resolve_tier_limits(Some(tier)).await;

    let res = json(
        200,
        &j!({
            "tier": tier,
            "max_images_per_album": limits.max_images_per_album.max(1),
            "max_keys": if tier == "pro" { 25 } else { 5 },
            "hourly_request_limit": limits.max_requests.max(1),
            "daily_tokens": limits.daily_tokens,
            "is_unlimited": limits.daily_tokens < 0,
        }),
    );
    with_header(
        res,
        "cache-control",
        "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
    )
}

// GET /api/user/token-quota: read today's quota from the cookie.
pub async fn token_quota(method: Method, headers: HeaderMap) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }

    let claims = get_claims(&headers);
    let user_id = claims
        .as_ref()
        .map(|c| c.sub.clone())
        .unwrap_or_else(|| "guest".to_string());
    let tier = claims
        .as_ref()
        .map(|c| c.tier.clone())
        .filter(|t| !t.is_empty())
        .unwrap_or_else(|| "free".to_string())
        .to_lowercase();
    let today = today_utc();

    let existing_jwt = read_quota_jwt(&headers, None);
    let existing = verify_quota_jwt(existing_jwt.as_deref());
    if let (Some(jwt), Some(existing)) = (existing_jwt.as_deref(), existing.as_ref()) {
        if existing.sub == user_id && existing.tier == tier && existing.date == today {
            return with_set_cookies(
                json(200, &build_quota_response(existing, jwt)),
                vec![quota_cookie(jwt)],
            );
        }
    }

    let daily_limit = resolve_daily_limit(Some(&tier)).await;
    let next = create_quota_claims(&user_id, &tier, daily_limit);
    let jwt = match sign_quota(&next) {
        Ok(jwt) => jwt,
        Err(message) => return error(500, &message),
    };

    with_set_cookies(
        json(200, &build_quota_response(&next, &jwt)),
        vec![quota_cookie(&jwt)],
    )
}

// POST /api/user/token-quota/consume: use one token.
pub async fn token_quota_consume(method: Method, headers: HeaderMap, body: Bytes) -> Resp {
    if method != Method::POST {
        return method_not_allowed("POST");
    }

    let body = body_json(&body);
    let claims = get_claims(&headers);
    let user_id = claims
        .as_ref()
        .map(|c| c.sub.clone())
        .unwrap_or_else(|| "guest".to_string());
    let tier = claims
        .as_ref()
        .map(|c| c.tier.clone())
        .filter(|t| !t.is_empty())
        .unwrap_or_else(|| "free".to_string())
        .to_lowercase();
    let today = today_utc();

    let ip = crate::auth::extract_client_ip(&headers).unwrap_or_else(|| "unknown".to_string());
    if let Err(retry) = rate_limit::check(
        &format!("quota_consume:{ip}"),
        240,
        std::time::Duration::from_secs(60),
    ) {
        return with_header(
            error(429, "Too many requests. Please try again later."),
            "retry-after",
            &retry.to_string(),
        );
    }

    let raw_count = js_number(field(&body, "count"));
    let amount: i64 = if !raw_count.is_finite() || raw_count <= 0.0 {
        1
    } else if raw_count >= 10_000_000.0 {
        10_000_000
    } else {
        (raw_count.floor() as i64).max(1)
    };

    let body_jwt = body.get("token_jwt");
    let existing_jwt = read_quota_jwt(&headers, body_jwt);
    let existing = verify_quota_jwt(existing_jwt.as_deref());

    let mut current: TokenQuotaClaims = match existing {
        Some(existing)
            if existing.sub == user_id && existing.tier == tier && existing.date == today =>
        {
            existing
        }
        _ => create_quota_claims(&user_id, &tier, resolve_daily_limit(Some(&tier)).await),
    };

    let new_used = current.used.saturating_add(amount);
    let is_unlimited = current.limit < 0;
    if !is_unlimited && new_used > current.limit {
        let rejected_jwt = match sign_quota(&current) {
            Ok(jwt) => jwt,
            Err(message) => return error(500, &message),
        };
        return json(429, &build_quota_response(&current, &rejected_jwt));
    }

    current.used = new_used;
    let jwt = match sign_quota(&current) {
        Ok(jwt) => jwt,
        Err(message) => return error(500, &message),
    };

    with_set_cookies(
        json(200, &build_quota_response(&current, &jwt)),
        vec![quota_cookie(&jwt)],
    )
}

struct Incoming {
    provider: String,
    key: String,
    gmail: Option<String>,
}

// API key helpers: dedupe key, format rows, and check limits.
fn normalize_pair(provider: &str, key: &str) -> String {
    format!("{}::{}", provider.trim().to_lowercase(), key.trim())
}

// Shape one api_keys row for the client.
fn format_api_key_row(row: &Value) -> Value {
    j!({
        "id": js_str(field(row, "id")),
        "provider": js_str(field(row, "provider")),
        "key": js_str(field(row, "key")),
        "gmail": nullable_str(field(row, "gmail")).unwrap_or_default(),
        "created_at": js_str(field(row, "created_at")),
        "updated_at": js_str(field(row, "updated_at")),
    })
}

const API_KEY_SELECT: &str = "select=id,provider,key,gmail,created_at,updated_at";

// Max keys allowed per provider for each tier.
fn max_keys_for_tier(tier: &str) -> usize {
    if normalize_tier(Some(tier)) == "pro" {
        25
    } else {
        5
    }
}

const MAX_PROVIDER_LEN: usize = 100;
const MAX_KEY_LEN: usize = 4096;
const MAX_GMAIL_LEN: usize = 254;

// 400 response when the key limit is reached.
fn key_limit_error(tier: &str) -> Resp {
    error(
        400,
        &format!(
            "API key limit reached for your tier (max {} keys)",
            max_keys_for_tier(tier)
        ),
    )
}

// Find the user id and tier behind the token claims.
async fn resolve_account(claims: &AuthClaims) -> Option<(String, String)> {
    let tier_of = |row: &Value| {
        let t = js_str(field(row, "tier"));
        if t.is_empty() {
            if claims.tier.is_empty() {
                "free".to_string()
            } else {
                claims.tier.clone()
            }
        } else {
            t
        }
    };

    let by_id_query = format!(
        "select=id,tier&id=eq.{}&limit=1",
        supabase::encode(&claims.sub)
    );
    if let Ok(Some(row)) = supabase::get_one("users", &by_id_query).await {
        let id = js_str(field(&row, "id"));
        if !id.is_empty() {
            return Some((id, tier_of(&row)));
        }
    }

    let email = claims.email.trim().to_lowercase();
    if !email.is_empty() {
        let by_email_query = format!(
            "select=id,tier&email=eq.{}&limit=1",
            supabase::encode(&email)
        );
        if let Ok(Some(row)) = supabase::get_one("users", &by_email_query).await {
            let id = js_str(field(&row, "id"));
            if !id.is_empty() {
                return Some((id, tier_of(&row)));
            }
        }
    }
    None
}

const ACCOUNT_NOT_FOUND: &str =
    "Account not found in database. Please sign out and sign in again.";

/// Active blocks are enforced on API-key access even when the JWT is still valid.
async fn blocked_account_response(claims: &AuthClaims) -> Option<Resp> {
    if !supabase::is_configured() {
        return None;
    }
    let query = format!(
        "select=is_blocked,block_reason,blocked_until&id=eq.{}&limit=1",
        supabase::encode(&claims.sub)
    );
    let row = match supabase::get_one("users", &query).await {
        Ok(Some(row)) => row,
        _ => return None,
    };
    let blocked_until = crate::auth::to_ms(field(&row, "blocked_until"));
    let now_ms = chrono::Utc::now().timestamp_millis();
    let is_blocked = crate::util::truthy(field(&row, "is_blocked"))
        && (blocked_until.is_none() || blocked_until.unwrap_or(0) > now_ms);
    if !is_blocked {
        return None;
    }
    let reason = nullable_str(field(&row, "block_reason"))
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Your account has been suspended.".to_string());
    Some(error(403, &reason))
}

// GET/PUT /api/user/api-keys: list or sync provider keys.
pub async fn api_keys(method: Method, headers: HeaderMap, body: Bytes) -> Resp {
    let Some(claims) = get_claims(&headers) else {
        return error(401, "Unauthorized");
    };
    if let Some(resp) = blocked_account_response(&claims).await {
        return resp;
    }

    if method == Method::GET {
        if !supabase::is_configured() {
            return error(503, "Database is not configured");
        }
        let Some((user_id, _tier)) = resolve_account(&claims).await else {
            return error(401, ACCOUNT_NOT_FOUND);
        };

        let query = format!(
            "{API_KEY_SELECT}&user_id=eq.{}&order=created_at.asc",
            supabase::encode(&user_id)
        );
        match supabase::get("api_keys", &query).await {
            Ok(rows) => json(200, &Value::Array(rows.iter().map(format_api_key_row).collect())),
            Err(message) => error(500, &format!("Database error: {message}")),
        }
    } else if method == Method::PUT {
        if !supabase::is_configured() {
            return error(503, "Database is not configured");
        }
        let Some((user_id, tier)) = resolve_account(&claims).await else {
            return error(401, ACCOUNT_NOT_FOUND);
        };

        let body = body_json(&body);
        let mode = body
            .get("mode")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_lowercase())
            .unwrap_or_else(|| "sync".to_string());
        let replace_mode = mode == "replace";

        let incoming_raw = body
            .get("keys")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();

        let mut incoming_map: HashMap<String, Incoming> = HashMap::new();
        let mut incoming_order: Vec<String> = Vec::new();
        for item in incoming_raw.iter() {
            let provider = item
                .get("provider")
                .and_then(|v| v.as_str())
                .map(|s| s.trim().to_string())
                .unwrap_or_default();
            let key = item
                .get("key")
                .and_then(|v| v.as_str())
                .map(|s| s.trim().to_string())
                .unwrap_or_default();
            if provider.is_empty() || key.is_empty() {
                continue;
            }
            if provider.chars().count() > MAX_PROVIDER_LEN {
                return error(400, "Provider is too long");
            }
            if key.chars().count() > MAX_KEY_LEN {
                return error(400, "Key is too long");
            }
            let gmail = item
                .get("gmail")
                .and_then(|v| v.as_str())
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            if gmail.as_deref().map(|g| g.chars().count()).unwrap_or(0) > MAX_GMAIL_LEN {
                return error(400, "Gmail is too long");
            }
            let pair = normalize_pair(&provider, &key);
            if !incoming_map.contains_key(&pair) {
                incoming_map.insert(
                    pair.clone(),
                    Incoming {
                        provider,
                        key,
                        gmail,
                    },
                );
                incoming_order.push(pair);
            }
        }

        let max_keys = max_keys_for_tier(&tier);
        if replace_mode && incoming_order.len() > max_keys {
            return key_limit_error(&tier);
        }

        let existing_query = format!(
            "{API_KEY_SELECT}&user_id=eq.{}&order=created_at.asc",
            supabase::encode(&user_id)
        );
        let existing_rows = match supabase::get("api_keys", &existing_query).await {
            Ok(rows) => rows,
            Err(message) => return error(500, &format!("Database error: {message}")),
        };

        let mut existing_by_pair: HashMap<String, Value> = HashMap::new();
        let mut existing_order: Vec<String> = Vec::new();
        for row in &existing_rows {
            let pair = normalize_pair(
                &js_str(field(row, "provider")),
                &js_str(field(row, "key")),
            );
            if !existing_by_pair.contains_key(&pair) {
                existing_order.push(pair.clone());
            }
            existing_by_pair.insert(pair, row.clone());
        }

        let now = supabase::now_iso();
        let mut to_insert: Vec<Value> = Vec::new();
        let mut to_update: Vec<(String, Option<String>)> = Vec::new();
        let mut to_delete_ids: Vec<String> = Vec::new();
        let mut pulled = 0usize;

        if replace_mode {
            let mut kept_pairs = std::collections::HashSet::new();
            for row in &existing_rows {
                let pair = normalize_pair(
                    &js_str(field(row, "provider")),
                    &js_str(field(row, "key")),
                );
                let id = js_str(field(row, "id"));
                match incoming_map.get(&pair) {
                    None => {
                        if !id.is_empty() {
                            to_delete_ids.push(id);
                        }
                    }
                    Some(local) => {
                        if !kept_pairs.insert(pair) {
                            if !id.is_empty() {
                                to_delete_ids.push(id);
                            }
                            continue;
                        }
                        let row_gmail = nullable_str(field(row, "gmail"));
                        if local.gmail != row_gmail {
                            to_update.push((id, local.gmail.clone()));
                        }
                    }
                }
            }
        } else {
            for pair in &existing_order {
                let row = &existing_by_pair[pair];
                match incoming_map.get(pair) {
                    None => pulled += 1,
                    Some(local) => {
                        if let Some(gmail) = &local.gmail {
                            let row_gmail = nullable_str(field(row, "gmail"));
                            if Some(gmail.clone()) != row_gmail {
                                to_update.push((js_str(field(row, "id")), Some(gmail.clone())));
                            }
                        }
                    }
                }
            }
        }

        for pair in &incoming_order {
            if !existing_by_pair.contains_key(pair) {
                let item = &incoming_map[pair];
                to_insert.push(j!({
                    "id": uuid::Uuid::new_v4().to_string(),
                    "user_id": user_id,
                    "provider": item.provider,
                    "key": item.key,
                    "gmail": item.gmail,
                    "created_at": now,
                    "updated_at": now,
                }));
            }
        }

        if !replace_mode && !to_insert.is_empty() && existing_rows.len() + to_insert.len() > max_keys {
            return key_limit_error(&tier);
        }

        if !to_delete_ids.is_empty() {
            let ids_csv = to_delete_ids
                .iter()
                .map(|id| supabase::encode(id))
                .collect::<Vec<_>>()
                .join(",");
            let delete_query = format!(
                "user_id=eq.{}&id=in.({})",
                supabase::encode(&user_id),
                ids_csv
            );
            if let Err(err) = supabase::delete("api_keys", &delete_query).await {
                return error(500, &format!("Database error: {}", err.message));
            }
        }

        if !to_insert.is_empty() {
            if let Err(err) = supabase::insert("api_keys", Value::Array(to_insert.clone()), false).await {
                return error(500, &format!("Database error: {}", err.message));
            }
        }

        for (id, gmail) in &to_update {
            let patch = j!({ "gmail": gmail, "updated_at": now });
            let update_query = format!(
                "id=eq.{}&user_id=eq.{}",
                supabase::encode(id),
                supabase::encode(&user_id)
            );
            if let Err(err) = supabase::update("api_keys", &update_query, patch).await {
                return error(500, &format!("Database error: {}", err.message));
            }
        }

        let final_query = format!(
            "{API_KEY_SELECT}&user_id=eq.{}&order=created_at.asc",
            supabase::encode(&user_id)
        );
        let final_rows = match supabase::get("api_keys", &final_query).await {
            Ok(rows) => rows,
            Err(message) => return error(500, &format!("Database error: {message}")),
        };

        json(
            200,
            &j!({
                "keys": final_rows.iter().map(format_api_key_row).collect::<Vec<_>>(),
                "uploaded": to_insert.len(),
                "deleted": to_delete_ids.len(),
                "pulled": pulled,
                "updated": to_update.len(),
                "syncedAt": chrono::Utc::now().timestamp_millis(),
            }),
        )
    } else if method == Method::POST {
        let body = body_json(&body);
        let provider = body_str(&body, "provider").trim().to_string();
        let key = body_str(&body, "key").trim().to_string();
        let gmail = body
            .get("gmail")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        if provider.is_empty() || key.is_empty() {
            return error(400, "Provider and key are required");
        }
        if provider.chars().count() > MAX_PROVIDER_LEN {
            return error(400, "Provider is too long");
        }
        if key.chars().count() > MAX_KEY_LEN {
            return error(400, "Key is too long");
        }
        if gmail.as_deref().map(|g| g.chars().count()).unwrap_or(0) > MAX_GMAIL_LEN {
            return error(400, "Gmail is too long");
        }

        let now = supabase::now_iso();

        if supabase::is_configured() {
            let Some((user_id, tier)) = resolve_account(&claims).await else {
                return error(401, ACCOUNT_NOT_FOUND);
            };

            let check_query = format!(
                "{API_KEY_SELECT}&user_id=eq.{}&provider=eq.{}&key=eq.{}&limit=1",
                supabase::encode(&user_id),
                supabase::encode(&provider),
                supabase::encode(&key)
            );
            let existing = match supabase::get_one("api_keys", &check_query).await {
                Ok(row) => row,
                Err(message) => return error(500, &format!("Database error: {message}")),
            };

            if let Some(row) = existing {
                let row_gmail = nullable_str(field(&row, "gmail"));
                if let Some(gmail_value) = &gmail {
                    if Some(gmail_value.clone()) != row_gmail {
                        let patch = j!({ "gmail": gmail_value, "updated_at": now });
                        let update_query = format!(
                            "id=eq.{}&user_id=eq.{}",
                            supabase::encode(&js_str(field(&row, "id"))),
                            supabase::encode(&user_id)
                        );
                        let _ = supabase::update("api_keys", &update_query, patch).await;
                    }
                }
                let mut merged = row.clone();
                if let Some(obj) = merged.as_object_mut() {
                    obj.insert(
                        "gmail".to_string(),
                        match &gmail {
                            Some(g) => Value::String(g.clone()),
                            None => field(&row, "gmail").clone(),
                        },
                    );
                    obj.insert("updated_at".to_string(), Value::String(now));
                }
                return json(200, &format_api_key_row(&merged));
            }

            let count_query = format!(
                "select=id&user_id=eq.{}",
                supabase::encode(&user_id)
            );
            let current_count = match supabase::get("api_keys", &count_query).await {
                Ok(rows) => rows.len(),
                Err(message) => return error(500, &format!("Database error: {message}")),
            };
            if current_count >= max_keys_for_tier(&tier) {
                return key_limit_error(&tier);
            }

            let key_id = uuid::Uuid::new_v4().to_string();
            let row = j!({
                "id": key_id,
                "user_id": user_id,
                "provider": provider,
                "key": key,
                "gmail": gmail,
                "created_at": now,
                "updated_at": now,
            });
            if let Err(err) = supabase::insert("api_keys", row, false).await {
                return error(500, &format!("Database error: {}", err.message));
            }

            return json(
                200,
                &j!({
                    "id": key_id,
                    "provider": provider,
                    "key": key,
                    "gmail": gmail.unwrap_or_default(),
                    "created_at": now,
                    "updated_at": now,
                }),
            );
        }

        error(503, "Database is not configured")
    } else {
        method_not_allowed("GET, POST, PUT")
    }
}
