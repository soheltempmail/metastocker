// Admin API routes. Login, stats, payments, tier limits, health, and user actions.
use crate::admin_data::fetch_user_details;
use crate::auth::{extract_client_ip, require_admin, to_ms};
use crate::jwt::create_auth_token;
use crate::rate_limit;
use crate::response::{body_json, error, json, method_not_allowed, with_header, Resp};
use crate::rows::{annotate_multi_accounts, to_payment_summary, to_user_summary};
use crate::supabase;
use crate::tier_limits::{clear_tier_limits_cache, normalize_tier, serialize_tier_limit_row};
use crate::util::{body_str, field, js_number, js_str, truthy};
use axum::body::Bytes;
use axum::extract::{Path, Query};
use axum::http::{HeaderMap, Method};
use serde_json::{Value, json as j};
use std::collections::HashMap;

// Small response helpers for admin routes.
fn denied(err: (u16, String)) -> Resp {
    error(err.0, &err.1)
}

// 500 response that hides database details from the client.
fn db_error(message: impl std::fmt::Display) -> Resp {
    error(500, &format!("Database error: {message}"))
}

// Whole numbers stay integers in JSON.
fn num_value(n: f64) -> Value {
    if n.fract() == 0.0 && n.abs() < 9_007_199_254_740_992.0 {
        Value::from(n as i64)
    } else {
        Value::from(n)
    }
}

// GET /api/admin/admins: list admin accounts.
pub async fn admins(method: Method, headers: HeaderMap) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }
    let _admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    if !supabase::is_configured() {
        return json(200, &j!([]));
    }

    let rows = match supabase::get("users", "select=*&is_admin=eq.true&order=created_at.desc").await {
        Ok(rows) => rows,
        Err(message) => return db_error(message),
    };

    json(
        200,
        &Value::Array(rows.iter().map(to_user_summary).collect()),
    )
}

// POST /api/admin/login: admin sign-in with username and password.
pub async fn login(method: Method, headers: HeaderMap, body: Bytes) -> Resp {
    if method != Method::POST {
        return method_not_allowed("POST");
    }

    let ip = extract_client_ip(&headers).unwrap_or_else(|| "unknown".to_string());
    if let Err(retry) = rate_limit::check(
        &format!("admin_login:{ip}"),
        10,
        std::time::Duration::from_secs(300),
    ) {
        return with_header(
            error(429, "Too many requests. Please try again later."),
            "retry-after",
            &retry.to_string(),
        );
    }

    let body = body_json(&body);
    let username = body_str(&body, "username").trim().to_string();
    let password = body_str(&body, "password");

    if username.is_empty() || password.is_empty() {
        return error(400, "Username and password are required");
    }

    if supabase::is_configured() {
        let query = format!(
            "select=id,username,password&username=ilike.{}&limit=1",
            supabase::encode(&username)
        );
        if let Ok(Some(row)) = supabase::get_one("admins", &query).await {
            let admin_id = js_str(field(&row, "id"));
            let admin_username = js_str(field(&row, "username"));
            let admin_password = js_str(field(&row, "password"));
            if !admin_password.is_empty()
                && bcrypt::verify(&password, &admin_password).unwrap_or(false)
            {
                let token = match create_auth_token(&admin_id, &admin_username, "admin") {
                    Ok(token) => token,
                    Err(message) => return error(500, &message),
                };
                return json(
                    200,
                    &j!({
                        "token": token,
                        "admin_id": admin_id,
                        "username": admin_username,
                        "role": "admin",
                    }),
                );
            }
            return error(401, "Invalid admin username or password");
        }
    }

    // Fallback only when no admin row matches: an exact configured credential.
    let env_username = std::env::var("ADMIN_USERNAME")
        .unwrap_or_else(|_| "Admin".to_string())
        .trim()
        .to_string();
    let env_password = std::env::var("ADMIN_PASSWORD").unwrap_or_default();

    if !env_password.is_empty()
        && username.to_lowercase() == env_username.to_lowercase()
        && password == env_password
    {
        let token = match create_auth_token("admin-env", &env_username, "admin") {
            Ok(token) => token,
            Err(message) => return error(500, &message),
        };
        return json(
            200,
            &j!({
                "token": token,
                "admin_id": "admin-env",
                "username": env_username,
                "role": "admin",
            }),
        );
    }

    error(401, "Invalid admin username or password")
}

// GET /api/admin/me: check the current admin session.
pub async fn me(method: Method, headers: HeaderMap) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }
    let admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };
    json(
        200,
        &j!({
            "admin_id": admin.sub,
            "username": admin.email,
            "role": "admin",
        }),
    )
}

// GET /api/admin/payments: list payments.
pub async fn payments(method: Method, headers: HeaderMap) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }
    let _admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    if !supabase::is_configured() {
        return json(200, &j!([]));
    }

    let rows = match supabase::get("payments", "select=*&order=created_at.desc").await {
        Ok(rows) => rows,
        Err(message) => return db_error(message),
    };

    json(
        200,
        &Value::Array(rows.iter().map(to_payment_summary).collect()),
    )
}

// POST /api/admin/payments/status: approve or reject a payment.
pub async fn payment_status(method: Method, headers: HeaderMap, body: Bytes) -> Resp {
    if method != Method::POST {
        return method_not_allowed("POST");
    }
    let _admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    let body = body_json(&body);
    let payment_id = body_str(&body, "payment_id").trim().to_string();
    let status = body_str(&body, "status").trim().to_lowercase();

    if payment_id.is_empty() {
        return error(400, "payment_id is required");
    }
    if status != "pending" && status != "approved" && status != "rejected" {
        return error(
            400,
            "Invalid status. Must be 'pending', 'approved', or 'rejected'",
        );
    }

    if !supabase::is_configured() {
        return error(404, "Payment not found");
    }

    let patch = j!({
        "status": status,
        "approved_at": if status == "approved" { Some(supabase::now_iso()) } else { None },
    });
    let query = format!("id=eq.{}", supabase::encode(&payment_id));
    let updated = match supabase::update("payments", &query, patch).await {
        Ok(rows) => rows.into_iter().next(),
        Err(err) => return db_error(err.message),
    };
    let Some(row) = updated else {
        return error(404, "Payment not found");
    };

    let payment = to_payment_summary(&row);

    if status == "approved" {
        let user_patch = j!({ "tier": "pro", "updated_at": supabase::now_iso() });
        let user_query = format!(
            "id=eq.{}",
            supabase::encode(&js_str(field(&payment, "user_id")))
        );
        let _ = supabase::update("users", &user_query, user_patch).await;
    }

    json(200, &payment)
}

// Region label for the system health page.
fn parse_db_region() -> String {
    let url = match std::env::var("DATABASE_URL") {
        Ok(url) if !url.is_empty() => url,
        _ => return "not-configured".to_string(),
    };

    let after_at = url.split('@').nth(1).unwrap_or(&url);
    let host = after_at
        .split([':', '/', '?'])
        .next()
        .unwrap_or("")
        .trim();

    if let Some(prefix) = host.strip_suffix(".pooler.supabase.com") {
        if prefix.is_empty() {
            return host.to_string();
        }
        return prefix.to_string();
    }
    if host.ends_with(".supabase.co") {
        return "supabase-direct".to_string();
    }
    if host.is_empty() {
        "unknown".to_string()
    } else {
        host.to_string()
    }
}

// GET /api/admin/system-health: database and service status.
pub async fn system_health(method: Method, headers: HeaderMap) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }
    let _admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    let region = parse_db_region();
    let checked_at = chrono::Utc::now().timestamp_millis();

    if supabase::is_configured() {
        let started = std::time::Instant::now();
        if let Ok(count) = supabase::count("users", "select=id").await {
            let latency = started.elapsed().as_millis() as i64;
            return json(
                200,
                &j!({
                    "connected": true,
                    "latency_ms": latency,
                    "users_in_db": count,
                    "region": region,
                    "checked_at": checked_at,
                }),
            );
        }
    }

    json(
        200,
        &j!({
            "connected": false,
            "latency_ms": 0,
            "users_in_db": 0,
            "region": region,
            "checked_at": checked_at,
        }),
    )
}

// GET/PUT /api/admin/tier-limits: read or update plan limits.
pub async fn tier_limits(method: Method, headers: HeaderMap, body: Bytes) -> Resp {
    let _admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    let db = supabase::is_configured();

    if method == Method::GET {
        if !db {
            return json(200, &j!({ "tiers": [] }));
        }
        let rows = match supabase::get("tier_limits", "select=*&order=tier.asc").await {
            Ok(rows) => rows,
            Err(message) => return db_error(message),
        };
        return json(
            200,
            &j!({
                "tiers": rows.iter().map(serialize_tier_limit_row).collect::<Vec<_>>(),
            }),
        );
    }

    if method == Method::POST {
        let body = body_json(&body);
        let requested_tier = body_str(&body, "tier").trim().to_lowercase();
        let max_requests = js_number(field(&body, "max_requests"));
        let max_images = js_number(field(&body, "max_images_per_album"));
        let max_albums = js_number(field(&body, "max_albums"));
        let daily_tokens = match body.get("daily_tokens") {
            None | Some(Value::Null) => 100.0,
            Some(value) => js_number(value),
        };

        if requested_tier != "free" && requested_tier != "pro" {
            return error(400, "Invalid tier. Must be 'free' or 'pro'");
        }
        if !max_requests.is_finite()
            || !max_images.is_finite()
            || !max_albums.is_finite()
            || max_requests < 1.0
            || max_images < 1.0
            || max_albums < 1.0
        {
            return error(400, "All limits must be at least 1");
        }
        if !daily_tokens.is_finite() || daily_tokens < -1.0 {
            return error(400, "Daily tokens must be -1 (unlimited) or 0 or greater");
        }

        if !db {
            return error(503, "Database unavailable");
        }

        let tier = normalize_tier(Some(&requested_tier));
        let now = supabase::now_iso();
        let row = j!({
            "tier": tier,
            "maxRequests": num_value(max_requests),
            "max_images_per_album": num_value(max_images),
            "max_albums": num_value(max_albums),
            "daily_tokens": num_value(daily_tokens),
            "updated_at": now,
        });

        match supabase::upsert("tier_limits", "tier", row).await {
            Ok(stored) => {
                clear_tier_limits_cache();
                let serialized = match stored {
                    Some(stored_row) => serialize_tier_limit_row(&stored_row),
                    None => j!({
                        "tier": tier,
                        "max_requests": num_value(max_requests),
                        "max_images_per_album": num_value(max_images),
                        "max_albums": num_value(max_albums),
                        "daily_tokens": num_value(daily_tokens),
                        "updated_at": to_ms(&Value::String(now)).unwrap_or(0),
                    }),
                };
                json(200, &serialized)
            }
            Err(err) => db_error(err.message),
        }
    } else {
        method_not_allowed("GET, POST")
    }
}

// DELETE /api/admin/users/{id}: delete one user.
pub async fn delete_user(method: Method, headers: HeaderMap, Path(user_id): Path<String>) -> Resp {
    if method != Method::DELETE {
        return method_not_allowed("DELETE");
    }
    let admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    let target_id = user_id.trim().to_string();
    if target_id.is_empty() {
        return error(400, "User ID is required");
    }
    if target_id == admin.sub {
        return error(400, "Cannot delete the currently authenticated admin account");
    }

    if !supabase::is_configured() {
        return error(503, "Database unavailable");
    }

    let lookup = format!("select=is_admin&id=eq.{}&limit=1", supabase::encode(&target_id));
    let row = match supabase::get_one("users", &lookup).await {
        Ok(row) => row,
        Err(message) => return db_error(message),
    };
    let Some(row) = row else {
        return error(404, "User not found");
    };
    if truthy(field(&row, "is_admin")) {
        return error(403, "Administrator accounts cannot be deleted here");
    }

    let delete_query = format!("id=eq.{}", supabase::encode(&target_id));
    if let Err(err) = supabase::delete("users", &delete_query).await {
        return db_error(err.message);
    }

    json(200, &j!({ "deleted": true, "user_id": target_id }))
}

// GET /api/admin/users/{id}/profile: full profile for one user.
pub async fn user_profile(
    method: Method,
    headers: HeaderMap,
    Path(user_id): Path<String>,
) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }
    let _admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    let user_id = user_id.trim().to_string();
    if user_id.is_empty() {
        return error(400, "User ID is required");
    }

    if !supabase::is_configured() {
        return error(404, "User not found");
    }

    match fetch_user_details(&user_id).await {
        Ok(Some(details)) => json(200, &details),
        Ok(None) => error(404, "User not found"),
        Err(message) => db_error(message),
    }
}

// GET /api/admin/users/details: details with payments for one user.
pub async fn user_details(
    method: Method,
    headers: HeaderMap,
    Query(query): Query<HashMap<String, String>>,
) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }
    let admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    let target_id = query
        .get("user_id")
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(admin.sub);

    if !supabase::is_configured() {
        return error(404, "User not found");
    }

    match fetch_user_details(&target_id).await {
        Ok(Some(details)) => json(200, &details),
        Ok(None) => error(404, "User not found"),
        Err(message) => db_error(message),
    }
}

// POST /api/admin/users/block: block or unblock a user.
pub async fn user_block(method: Method, headers: HeaderMap, body: Bytes) -> Resp {
    if method != Method::POST {
        return method_not_allowed("POST");
    }
    let admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    let body = body_json(&body);
    let target_id = body_str(&body, "user_id")
        .trim()
        .to_string();
    let target_id = if target_id.is_empty() {
        admin.sub.clone()
    } else {
        target_id
    };
    let is_blocked = truthy(field(&body, "is_blocked"));
    let raw_days = js_number(field(&body, "block_days"));
    let base_days = if raw_days == 0.0 || raw_days.is_nan() {
        30.0
    } else {
        raw_days
    };
    let days = (base_days as i64).max(1);

    let blocked_until: Option<String> = if is_blocked {
        let until = chrono::Utc::now() + chrono::Duration::days(days);
        Some(until.to_rfc3339_opts(chrono::SecondsFormat::Millis, true))
    } else {
        None
    };

    // Extract before moving the body fields.
    let block_reason = match body.get("block_reason") {
        Some(Value::Null) | None => Value::Null,
        Some(value) => value.clone(),
    };

    if !supabase::is_configured() {
        return error(404, "User not found");
    }

    let patch = j!({
        "is_blocked": is_blocked,
        "block_reason": block_reason,
        "block_days": if is_blocked { Value::from(days) } else { Value::Null },
        "blocked_until": blocked_until,
        "updated_at": supabase::now_iso(),
    });

    let query = format!("id=eq.{}", supabase::encode(&target_id));
    let updated = match supabase::update("users", &query, patch).await {
        Ok(rows) => rows.into_iter().next(),
        Err(err) => return db_error(err.message),
    };
    let Some(row) = updated else {
        return error(404, "User not found");
    };

    json(200, &to_user_summary(&row))
}

// POST /api/admin/users/tier: change a user's plan.
pub async fn user_tier(method: Method, headers: HeaderMap, body: Bytes) -> Resp {
    if method != Method::POST {
        return method_not_allowed("POST");
    }
    let admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    let body = body_json(&body);
    let body_user_id = body_str(&body, "user_id").trim().to_string();
    let target_id = if body_user_id.is_empty() {
        admin.sub
    } else {
        body_user_id
    };
    let tier = body_str(&body, "tier").trim().to_lowercase();

    if tier != "free" && tier != "pro" {
        return error(400, "Invalid tier. Must be 'free' or 'pro'");
    }

    if !supabase::is_configured() {
        return error(404, "User not found");
    }

    let patch = j!({ "tier": tier, "updated_at": supabase::now_iso() });
    let query = format!("id=eq.{}", supabase::encode(&target_id));
    let updated = match supabase::update("users", &query, patch).await {
        Ok(rows) => rows.into_iter().next(),
        Err(err) => return db_error(err.message),
    };
    let Some(row) = updated else {
        return error(404, "User not found");
    };

    json(200, &to_user_summary(&row))
}

// GET /api/admin/users: list users with search.
pub async fn users(method: Method, headers: HeaderMap) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }
    let _admin = match require_admin(&headers).await {
        Ok(admin) => admin,
        Err(err) => return denied(err),
    };

    if !supabase::is_configured() {
        return json(200, &j!([]));
    }

    let rows = match supabase::get("users", "select=*&order=created_at.desc").await {
        Ok(rows) => rows,
        Err(message) => return db_error(message),
    };

    let mut summaries: Vec<Value> = rows.iter().map(to_user_summary).collect();
    annotate_multi_accounts(&mut summaries);
    json(200, &Value::Array(summaries))
}
