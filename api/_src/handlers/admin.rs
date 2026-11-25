use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    routing::{delete, get, post},
    Json, Router,
};
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use std::collections::HashMap;
use std::env;
use std::time::Instant;

use crate::handlers::auth::{create_jwt, verify_jwt, Claims};
use crate::state::AppState;

fn configured_admin_username() -> String {
    env::var("ADMIN_USERNAME").unwrap_or_else(|_| "Admin".to_string())
}

fn configured_admin_password() -> String {
    env::var("ADMIN_PASSWORD").unwrap_or_else(|_| "".to_string())
}

/// Request: admin login
#[derive(Debug, Deserialize)]
pub struct AdminLoginRequest {
    pub username: String,
    pub password: String,
}

/// Response: admin login
#[derive(Debug, Serialize)]
pub struct AdminLoginResponse {
    pub token: String,
    pub admin_id: String,
    pub username: String,
    pub role: String,
}

/// Request: update user tier
#[derive(Debug, Deserialize)]
pub struct TierUpdateRequest {
    #[serde(default)]
    pub user_id: Option<String>,
    #[serde(default)]
    pub tier: String,
}

/// Request: block/unblock a user
#[derive(Debug, Deserialize)]
pub struct BlockUserRequest {
    #[serde(default)]
    pub user_id: Option<String>,
    pub is_blocked: bool,
    #[serde(default)]
    pub block_reason: Option<String>,
    #[serde(default)]
    pub block_days: Option<i32>,
}

/// Request: update payment status
#[derive(Debug, Deserialize)]
pub struct PaymentStatusRequest {
    pub payment_id: String,
    pub status: String,
}

/// Request: update tier limits
#[derive(Debug, Deserialize)]
pub struct UpdateTierLimitsRequest {
    pub tier: String,
    pub max_requests: i32,
    pub max_images_per_album: i32,
    pub max_albums: i32,
    #[serde(default = "default_daily_tokens")]
    pub daily_tokens: i32,
}

fn default_daily_tokens() -> i32 {
    100
}

/// Query: user details lookup
#[derive(Debug, Deserialize)]
pub struct UserDetailsQuery {
    pub user_id: Option<String>,
}

/// Response: user summary for admin view
#[derive(Debug, Serialize)]
pub struct AdminUserSummary {
    pub id: String,
    pub email: String,
    pub name: Option<String>,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub phone: Option<String>,
    pub tier: String,
    pub is_admin: bool,
    pub is_blocked: bool,
    pub created_at: i64,
    pub updated_at: i64,
    pub last_active_at: i64,
    pub last_ip: Option<String>,
    pub device_id: Option<String>,
    pub blocked_until: Option<i64>,
    pub multi_account_reasons: Vec<String>,
    pub multi_account_group: Option<String>,
}

/// Response: full user details for admin
#[derive(Debug, Serialize)]
pub struct AdminUserDetails {
    pub id: String,
    pub email: String,
    pub name: Option<String>,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub phone: Option<String>,
    pub image: Option<String>,
    pub division: Option<String>,
    pub city: Option<String>,
    pub address: Option<String>,
    pub tier: String,
    pub tier_expires_at: Option<i64>,
    pub email_verified: Option<i64>,
    pub is_admin: bool,
    pub is_blocked: bool,
    pub block_reason: Option<String>,
    pub block_days: Option<i32>,
    pub blocked_until: Option<i64>,
    pub has_seen_pro_modal: bool,
    pub has_seen_free_modal: bool,
    pub last_ip: Option<String>,
    pub device_id: Option<String>,
    pub consent_status: Option<String>,
    pub device_platform: Option<String>,
    pub last_active_at: i64,
    pub created_at: i64,
    pub updated_at: i64,
    pub total_payments: i64,
    pub total_spend: f64,
    pub spend_currency: String,
    pub total_usage: i64,
    pub daily_tokens_used: i32,
    pub payments: Vec<AdminPaymentSummary>,
}

/// Response: tier limits overview
#[derive(Debug, Serialize)]
pub struct AdminTierLimits {
    pub tier: String,
    pub max_requests: i64,
    pub max_images_per_album: i64,
    pub max_albums: i64,
    pub daily_tokens: i64,
    pub updated_at: i64,
}

/// Response: all tier limits
#[derive(Debug, Serialize)]
pub struct AdminTierLimitsResponse {
    pub tiers: Vec<AdminTierLimits>,
}

/// Response: payment record for admin view
#[derive(Debug, Serialize)]
pub struct AdminPaymentSummary {
    pub id: String,
    pub user_id: String,
    pub user_email: String,
    pub user_name: String,
    pub pack: String,
    pub amount: f64,
    pub currency: String,
    pub method: String,
    pub sender_phone: Option<String>,
    pub sender_email: String,
    pub transaction_id: Option<String>,
    pub screenshot_url: Option<String>,
    pub status: String,
    pub created_at: i64,
    pub approved_at: Option<i64>,
}

fn err_resp(status: StatusCode, msg: impl Into<String>) -> (StatusCode, Json<serde_json::Value>) {
    (status, Json(serde_json::json!({ "error": msg.into() })))
}

fn extract_claims(headers: &HeaderMap) -> Option<Claims> {
    headers
        .get("Authorization")
        .and_then(|h| h.to_str().ok())
        .and_then(|h| h.strip_prefix("Bearer "))
        .and_then(|token| verify_jwt(token).ok())
}

async fn require_admin(
    headers: &HeaderMap,
    state: &AppState,
) -> Result<Claims, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_claims(headers)
        .ok_or_else(|| err_resp(StatusCode::UNAUTHORIZED, "Admin authentication required"))?;

    if claims.tier == "admin" {
        return Ok(claims);
    }

    if let Ok(admin_emails) = env::var("ADMIN_EMAILS") {
        let email_lc = claims.email.to_lowercase();
        if admin_emails
            .split(',')
            .map(|s| s.trim().to_lowercase())
            .any(|s| !s.is_empty() && s == email_lc)
        {
            return Ok(claims);
        }
    }

    if let Some(pool) = &state.db {
        let is_admin = sqlx::query_scalar::<_, bool>("SELECT is_admin FROM users WHERE id = $1 LIMIT 1")
            .bind(&claims.sub)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten()
            .unwrap_or(false);
        if is_admin {
            return Ok(claims);
        }
    }

    Err(err_resp(StatusCode::FORBIDDEN, "Admin privileges required"))
}

const USER_SUMMARY_SELECT: &str = "id, email, name, first_name, last_name, phone, tier, is_admin, is_blocked, created_at, updated_at, COALESCE(last_active_at, updated_at, created_at) AS last_active_at, last_ip, device_id, blocked_until";

fn row_to_user_summary(row: &sqlx::postgres::PgRow) -> AdminUserSummary {
    let raw_name: Option<String> = row.get("name");
    let mut first_name: Option<String> = row.get("first_name");
    let mut last_name: Option<String> = row.get("last_name");

    if first_name.is_none() && last_name.is_none() {
        if let Some(full) = raw_name.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let mut parts = full.splitn(2, char::is_whitespace);
            first_name = parts.next().map(str::trim).filter(|s| !s.is_empty()).map(ToString::to_string);
            last_name = parts.next().map(str::trim).filter(|s| !s.is_empty()).map(ToString::to_string);
        }
    }

    AdminUserSummary {
        id: row.get::<String, _>("id"),
        email: row.get::<String, _>("email"),
        name: raw_name,
        first_name,
        last_name,
        phone: row.get::<Option<String>, _>("phone"),
        tier: row.get::<String, _>("tier"),
        is_admin: row.get::<bool, _>("is_admin"),
        is_blocked: row.get::<bool, _>("is_blocked"),
        created_at: row.get::<DateTime<Utc>, _>("created_at").timestamp_millis(),
        updated_at: row.get::<DateTime<Utc>, _>("updated_at").timestamp_millis(),
        last_active_at: row.get::<DateTime<Utc>, _>("last_active_at").timestamp_millis(),
        last_ip: row.get::<Option<String>, _>("last_ip"),
        device_id: row.get::<Option<String>, _>("device_id"),
        blocked_until: row
            .get::<Option<DateTime<Utc>>, _>("blocked_until")
            .map(|dt| dt.timestamp_millis()),
        multi_account_reasons: Vec::new(),
        multi_account_group: None,
    }
}

fn normalize_email_base(email: &str) -> Option<String> {
    let lower = email.trim().to_lowercase();
    let (local, domain) = lower.split_once('@')?;
    let base_local = local.split('+').next().unwrap_or(local);
    let normalized_local = if domain == "gmail.com" || domain == "googlemail.com" {
        base_local.replace('.', "")
    } else {
        base_local.to_string()
    };
    if normalized_local.is_empty() {
        return None;
    }
    let normalized_domain = if domain == "googlemail.com" {
        "gmail.com"
    } else {
        domain
    };
    Some(format!("{normalized_local}@{normalized_domain}"))
}

fn normalize_phone(phone: Option<&str>) -> Option<String> {
    let digits: String = phone?.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() >= 6 {
        Some(digits)
    } else {
        None
    }
}

fn normalize_full_name(user: &AdminUserSummary) -> Option<String> {
    let combined = match (user.first_name.as_deref(), user.last_name.as_deref()) {
        (Some(f), Some(l)) => format!("{} {}", f.trim(), l.trim()),
        _ => user.name.as_deref().unwrap_or("").trim().to_string(),
    };
    let clean = combined
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();
    if clean.len() >= 3 && clean != "admin" {
        Some(clean)
    } else {
        None
    }
}

fn annotate_multi_accounts(users: &mut [AdminUserSummary]) {
    let mut device_counts: HashMap<String, usize> = HashMap::new();
    let mut ip_counts: HashMap<String, usize> = HashMap::new();
    let mut phone_counts: HashMap<String, usize> = HashMap::new();
    let mut email_counts: HashMap<String, usize> = HashMap::new();
    let mut name_counts: HashMap<String, usize> = HashMap::new();

    for u in users.iter() {
        if let Some(d) = u.device_id.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            *device_counts.entry(d.to_string()).or_insert(0) += 1;
        }
        if let Some(ip) = u.last_ip.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            *ip_counts.entry(ip.to_string()).or_insert(0) += 1;
        }
        if let Some(p) = normalize_phone(u.phone.as_deref()) {
            *phone_counts.entry(p).or_insert(0) += 1;
        }
        if let Some(e) = normalize_email_base(&u.email) {
            *email_counts.entry(e).or_insert(0) += 1;
        }
        if let Some(n) = normalize_full_name(u) {
            *name_counts.entry(n).or_insert(0) += 1;
        }
    }

    for u in users.iter_mut() {
        let mut reasons = Vec::new();
        let mut group: Option<String> = None;

        if let Some(d) = u.device_id.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            if device_counts.get(d).copied().unwrap_or(0) > 1 {
                reasons.push("Shared Device".to_string());
                group.get_or_insert_with(|| format!("Device {}", &d[..d.len().min(8)]));
            }
        }
        if let Some(ip) = u.last_ip.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            if ip_counts.get(ip).copied().unwrap_or(0) > 1 {
                reasons.push("Shared IP".to_string());
                group.get_or_insert_with(|| format!("IP {ip}"));
            }
        }
        if let Some(p) = normalize_phone(u.phone.as_deref()) {
            if phone_counts.get(&p).copied().unwrap_or(0) > 1 {
                reasons.push("Shared Phone".to_string());
                group.get_or_insert_with(|| format!("Phone {p}"));
            }
        }
        if let Some(e) = normalize_email_base(&u.email) {
            if email_counts.get(&e).copied().unwrap_or(0) > 1 {
                reasons.push("Email Alias".to_string());
                group.get_or_insert_with(|| format!("Email {e}"));
            }
        }
        if let Some(n) = normalize_full_name(u) {
            if name_counts.get(&n).copied().unwrap_or(0) > 1 {
                reasons.push("Matching Name".to_string());
                group.get_or_insert_with(|| format!("Name {n}"));
            }
        }

        u.multi_account_reasons = reasons;
        u.multi_account_group = group;
    }
}

/// Handler: POST /api/admin/login
#[axum::debug_handler]
pub async fn admin_login(
    State(state): State<AppState>,
    Json(body): Json<AdminLoginRequest>,
) -> Result<Json<AdminLoginResponse>, (StatusCode, Json<serde_json::Value>)> {
    let username = body.username.trim();
    if username.is_empty() || body.password.is_empty() {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "Username and password are required",
        ));
    }

    // Primary and authoritative path: the `admins` table row. The
    // password must verify against the stored bcrypt hash, so any
    // username that is not actually an admin is rejected here.
    if let Some(pool) = &state.db {
        if let Ok(Some(row)) = sqlx::query(
            "SELECT id, username, password FROM admins WHERE LOWER(username) = LOWER($1) LIMIT 1",
        )
        .bind(username)
        .fetch_optional(pool)
        .await
        {
            let hash: String = row.get("password");
            if bcrypt::verify(&body.password, &hash).unwrap_or(false) {
                return Ok(Json(AdminLoginResponse {
                    token: create_jwt(&row.get::<String, _>("id"), &row.get::<String, _>("username"), "admin")
                        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Token error: {e}")))?,
                    admin_id: row.get::<String, _>("id"),
                    username: row.get::<String, _>("username"),
                    role: "admin".to_string(),
                }));
            }
            return Err(err_resp(
                StatusCode::UNAUTHORIZED,
                "Invalid admin username or password",
            ));
        }
    }

    // Fallback only when the database is unreachable: the username must
    // match the configured admin credential exactly. No arbitrary
    // username can ever succeed here.
    if !configured_admin_password().is_empty()
        && username.eq_ignore_ascii_case(configured_admin_username().trim())
        && body.password == configured_admin_password()
    {
        return Ok(Json(AdminLoginResponse {
            token: create_jwt("admin-env", &configured_admin_username(), "admin")
                .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Token error: {e}")))?,
            admin_id: "admin-env".to_string(),
            username: configured_admin_username(),
            role: "admin".to_string(),
        }));
    }

    Err(err_resp(StatusCode::UNAUTHORIZED, "Invalid admin username or password"))
}

/// Handler: GET /api/admin/me
#[axum::debug_handler]
pub async fn admin_me(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = require_admin(&headers, &state).await?;
    Ok(Json(serde_json::json!({
        "admin_id": claims.sub,
        "username": claims.email,
        "role": "admin"
    })))
}

/// Handler: list all users (admin only)
#[axum::debug_handler]
pub async fn list_users(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Result<Json<Vec<AdminUserSummary>>, (StatusCode, Json<serde_json::Value>)> {
    require_admin(&headers, &state).await?;

    if let Some(pool) = &state.db {
        let query_str = format!("SELECT {USER_SUMMARY_SELECT} FROM users ORDER BY created_at DESC");
        let rows = sqlx::query(&query_str)
            .fetch_all(pool)
            .await
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

        let mut users: Vec<AdminUserSummary> = rows.iter().map(row_to_user_summary).collect();
        annotate_multi_accounts(&mut users);
        return Ok(Json(users));
    }

    Ok(Json(Vec::new()))
}

async fn fetch_user_details_by_id(
    pool: &sqlx::PgPool,
    target_id: &str,
) -> Result<Option<AdminUserDetails>, (StatusCode, Json<serde_json::Value>)> {
    let row = sqlx::query(
        "SELECT id, email, name, first_name, last_name, phone, image, division, city, address, tier, tier_expires_at, email_verified, is_admin, is_blocked, block_reason, block_days, blocked_until, has_seen_pro_modal, has_seen_free_modal, last_ip, device_id, consent_status, device_platform, GREATEST(COALESCE(total_usage, 0), COALESCE(daily_tokens_used, 0))::bigint AS total_usage, COALESCE(daily_tokens_used, 0) AS daily_tokens_used, COALESCE(last_active_at, updated_at, created_at) AS last_active_at, created_at, updated_at FROM users WHERE id = $1 LIMIT 1",
    )
    .bind(target_id)
    .fetch_optional(pool)
    .await
    .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

    let Some(row) = row else {
        return Ok(None);
    };

    let raw_name: Option<String> = row.get("name");
    let mut first_name: Option<String> = row.get("first_name");
    let mut last_name: Option<String> = row.get("last_name");
    if first_name.is_none() && last_name.is_none() {
        if let Some(full) = raw_name.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let mut parts = full.splitn(2, char::is_whitespace);
            first_name = parts.next().map(str::trim).filter(|s| !s.is_empty()).map(ToString::to_string);
            last_name = parts.next().map(str::trim).filter(|s| !s.is_empty()).map(ToString::to_string);
        }
    }

    let payment_rows = sqlx::query(
        "SELECT id, user_id, user_email, user_name, pack, amount::float8 AS amount, currency, method, sender_phone, sender_email, transaction_id, screenshot_url, status, created_at, approved_at FROM payments WHERE user_id = $1 ORDER BY created_at DESC",
    )
    .bind(target_id)
    .fetch_all(pool)
    .await
    .unwrap_or_default();

    let payments: Vec<AdminPaymentSummary> = payment_rows
        .into_iter()
        .map(|prow| AdminPaymentSummary {
            id: prow.get("id"),
            user_id: prow.get("user_id"),
            user_email: prow.get("user_email"),
            user_name: prow.get("user_name"),
            pack: prow.get("pack"),
            amount: prow.get("amount"),
            currency: prow.get("currency"),
            method: prow.get("method"),
            sender_phone: prow.get("sender_phone"),
            sender_email: prow.get("sender_email"),
            transaction_id: prow.get("transaction_id"),
            screenshot_url: prow.get("screenshot_url"),
            status: prow.get("status"),
            created_at: prow.get::<DateTime<Utc>, _>("created_at").timestamp_millis(),
            approved_at: prow
                .get::<Option<DateTime<Utc>>, _>("approved_at")
                .map(|dt| dt.timestamp_millis()),
        })
        .collect();

    let total_payments = payments.len() as i64;
    let total_spend: f64 = payments
        .iter()
        .filter(|p| p.status.eq_ignore_ascii_case("approved"))
        .map(|p| p.amount)
        .sum();
    let spend_currency = payments
        .first()
        .map(|p| p.currency.clone())
        .unwrap_or_else(|| "BDT".to_string());

    Ok(Some(AdminUserDetails {
        id: row.get::<String, _>("id"),
        email: row.get::<String, _>("email"),
        name: raw_name,
        first_name,
        last_name,
        phone: row.get::<Option<String>, _>("phone"),
        image: row.get::<Option<String>, _>("image"),
        division: row.get::<Option<String>, _>("division"),
        city: row.get::<Option<String>, _>("city"),
        address: row.get::<Option<String>, _>("address"),
        tier: row.get::<String, _>("tier"),
        tier_expires_at: row
            .get::<Option<DateTime<Utc>>, _>("tier_expires_at")
            .map(|dt| dt.timestamp_millis()),
        email_verified: row
            .get::<Option<DateTime<Utc>>, _>("email_verified")
            .map(|dt| dt.timestamp_millis()),
        is_admin: row.get::<bool, _>("is_admin"),
        is_blocked: row.get::<bool, _>("is_blocked"),
        block_reason: row.get::<Option<String>, _>("block_reason"),
        block_days: row.get::<Option<i32>, _>("block_days"),
        blocked_until: row
            .get::<Option<DateTime<Utc>>, _>("blocked_until")
            .map(|dt| dt.timestamp_millis()),
        has_seen_pro_modal: row.get::<bool, _>("has_seen_pro_modal"),
        has_seen_free_modal: row.get::<bool, _>("has_seen_free_modal"),
        last_ip: row.get::<Option<String>, _>("last_ip"),
        device_id: row.get::<Option<String>, _>("device_id"),
        consent_status: row.get::<Option<String>, _>("consent_status"),
        device_platform: row.get::<Option<String>, _>("device_platform"),
        last_active_at: row.get::<DateTime<Utc>, _>("last_active_at").timestamp_millis(),
        created_at: row.get::<DateTime<Utc>, _>("created_at").timestamp_millis(),
        updated_at: row.get::<DateTime<Utc>, _>("updated_at").timestamp_millis(),
        total_payments,
        total_spend,
        spend_currency,
        total_usage: row.get::<i64, _>("total_usage"),
        daily_tokens_used: row.get::<i32, _>("daily_tokens_used"),
        payments,
    }))
}

/// Handler: get user details by ID (admin only)
#[axum::debug_handler]
pub async fn get_user(
    headers: HeaderMap,
    Query(query): Query<UserDetailsQuery>,
    State(state): State<AppState>,
) -> Result<Json<AdminUserDetails>, (StatusCode, Json<serde_json::Value>)> {
    let claims = require_admin(&headers, &state).await?;
    let target_id = query.user_id.unwrap_or(claims.sub);

    if let Some(pool) = &state.db {
        if let Some(details) = fetch_user_details_by_id(pool, &target_id).await? {
            return Ok(Json(details));
        }
    }

    Err(err_resp(StatusCode::NOT_FOUND, "User not found"))
}

/// Handler: get full profile via /api/admin/users/:user_id/profile
#[axum::debug_handler]
pub async fn get_user_profile_by_path(
    headers: HeaderMap,
    Path(user_id): Path<String>,
    State(state): State<AppState>,
) -> Result<Json<AdminUserDetails>, (StatusCode, Json<serde_json::Value>)> {
    require_admin(&headers, &state).await?;

    if let Some(pool) = &state.db {
        if let Some(details) = fetch_user_details_by_id(pool, user_id.trim()).await? {
            return Ok(Json(details));
        }
    }

    Err(err_resp(StatusCode::NOT_FOUND, "User not found"))
}

/// Handler: update user tier (admin only)
#[axum::debug_handler]
pub async fn update_user_tier(
    headers: HeaderMap,
    State(state): State<AppState>,
    Json(body): Json<TierUpdateRequest>,
) -> Result<Json<AdminUserSummary>, (StatusCode, Json<serde_json::Value>)> {
    let claims = require_admin(&headers, &state).await?;
    let target_id = body
        .user_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&claims.sub)
        .to_string();

    let tier = body.tier.trim().to_lowercase();
    if tier != "free" && tier != "pro" {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "Invalid tier. Must be 'free' or 'pro'",
        ));
    }

    if let Some(pool) = &state.db {
        let query_str = format!(
            "UPDATE users SET tier = $1, updated_at = NOW() WHERE id = $2 RETURNING {USER_SUMMARY_SELECT}"
        );
        let result = sqlx::query(&query_str)
            .bind(&tier)
            .bind(&target_id)
            .fetch_optional(pool)
            .await
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

        if let Some(row) = result {
            return Ok(Json(row_to_user_summary(&row)));
        }
    }

    Err(err_resp(StatusCode::NOT_FOUND, "User not found"))
}

/// Handler: block/unblock a user (admin only)
#[axum::debug_handler]
pub async fn block_user(
    headers: HeaderMap,
    State(state): State<AppState>,
    Json(body): Json<BlockUserRequest>,
) -> Result<Json<AdminUserSummary>, (StatusCode, Json<serde_json::Value>)> {
    let claims = require_admin(&headers, &state).await?;
    let target_id = body
        .user_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&claims.sub)
        .to_string();

    let days = body.block_days.unwrap_or(30).max(1);
    let blocked_until: Option<DateTime<Utc>> = if body.is_blocked {
        Some(Utc::now() + Duration::days(i64::from(days)))
    } else {
        None
    };

    if let Some(pool) = &state.db {
        let query_str = format!(
            "UPDATE users SET is_blocked = $1, block_reason = $2, block_days = $3, blocked_until = $4, updated_at = NOW() WHERE id = $5 RETURNING {USER_SUMMARY_SELECT}"
        );
        let result = sqlx::query(&query_str)
            .bind(body.is_blocked)
            .bind(&body.block_reason)
            .bind(if body.is_blocked { Some(days) } else { None })
            .bind(blocked_until)
            .bind(&target_id)
            .fetch_optional(pool)
            .await
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

        if let Some(row) = result {
            return Ok(Json(row_to_user_summary(&row)));
        }
    }

    Err(err_resp(StatusCode::NOT_FOUND, "User not found"))
}

/// Handler: list all admins
#[axum::debug_handler]
pub async fn list_admins(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Result<Json<Vec<AdminUserSummary>>, (StatusCode, Json<serde_json::Value>)> {
    require_admin(&headers, &state).await?;

    if let Some(pool) = &state.db {
        let query_str = format!(
            "SELECT {USER_SUMMARY_SELECT} FROM users WHERE is_admin = TRUE ORDER BY created_at DESC"
        );
        let rows = sqlx::query(&query_str)
            .fetch_all(pool)
            .await
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

        let admins = rows.iter().map(row_to_user_summary).collect();
        return Ok(Json(admins));
    }

    Ok(Json(Vec::new()))
}

/// Handler: list all payments (admin only)
#[axum::debug_handler]
pub async fn list_payments(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Result<Json<Vec<AdminPaymentSummary>>, (StatusCode, Json<serde_json::Value>)> {
    require_admin(&headers, &state).await?;

    if let Some(pool) = &state.db {
        let rows = sqlx::query(
            "SELECT id, user_id, user_email, user_name, pack, amount::float8 AS amount, currency, method, sender_phone, sender_email, transaction_id, screenshot_url, status, created_at, approved_at FROM payments ORDER BY created_at DESC",
        )
        .fetch_all(pool)
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

        let payments = rows
            .into_iter()
            .map(|row| AdminPaymentSummary {
                id: row.get("id"),
                user_id: row.get("user_id"),
                user_email: row.get("user_email"),
                user_name: row.get("user_name"),
                pack: row.get("pack"),
                amount: row.get("amount"),
                currency: row.get("currency"),
                method: row.get("method"),
                sender_phone: row.get("sender_phone"),
                sender_email: row.get("sender_email"),
                transaction_id: row.get("transaction_id"),
                screenshot_url: row.get("screenshot_url"),
                status: row.get("status"),
                created_at: row.get::<DateTime<Utc>, _>("created_at").timestamp_millis(),
                approved_at: row
                    .get::<Option<DateTime<Utc>>, _>("approved_at")
                    .map(|dt| dt.timestamp_millis()),
            })
            .collect();

        return Ok(Json(payments));
    }

    Ok(Json(Vec::new()))
}

/// Handler: approve or reject a payment (admin only)
#[axum::debug_handler]
pub async fn update_payment_status(
    headers: HeaderMap,
    State(state): State<AppState>,
    Json(body): Json<PaymentStatusRequest>,
) -> Result<Json<AdminPaymentSummary>, (StatusCode, Json<serde_json::Value>)> {
    require_admin(&headers, &state).await?;

    let status = body.status.trim().to_lowercase();
    if status != "pending" && status != "approved" && status != "rejected" {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "Invalid status. Must be 'pending', 'approved', or 'rejected'",
        ));
    }

    if let Some(pool) = &state.db {
        let approved_at = if status == "approved" {
            Some(Utc::now())
        } else {
            None
        };

        let row = sqlx::query(
            "UPDATE payments SET status = $1, approved_at = $2 WHERE id = $3 RETURNING id, user_id, user_email, user_name, pack, amount::float8 AS amount, currency, method, sender_phone, sender_email, transaction_id, screenshot_url, status, created_at, approved_at",
        )
        .bind(&status)
        .bind(approved_at)
        .bind(body.payment_id.trim())
        .fetch_optional(pool)
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

        if let Some(row) = row {
            let user_id: String = row.get("user_id");
            if status == "approved" {
                let _ = sqlx::query(
                    "UPDATE users SET tier = 'pro', updated_at = NOW() WHERE id = $1",
                )
                .bind(&user_id)
                .execute(pool)
                .await;
            }

            return Ok(Json(AdminPaymentSummary {
                id: row.get("id"),
                user_id,
                user_email: row.get("user_email"),
                user_name: row.get("user_name"),
                pack: row.get("pack"),
                amount: row.get("amount"),
                currency: row.get("currency"),
                method: row.get("method"),
                sender_phone: row.get("sender_phone"),
                sender_email: row.get("sender_email"),
                transaction_id: row.get("transaction_id"),
                screenshot_url: row.get("screenshot_url"),
                status: row.get("status"),
                created_at: row.get::<DateTime<Utc>, _>("created_at").timestamp_millis(),
                approved_at: row
                    .get::<Option<DateTime<Utc>>, _>("approved_at")
                    .map(|dt| dt.timestamp_millis()),
            }));
        }
    }

    Err(err_resp(StatusCode::NOT_FOUND, "Payment not found"))
}

/// Handler: get tier limits overview
#[axum::debug_handler]
pub async fn get_tier_limits_admin(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Result<Json<AdminTierLimitsResponse>, (StatusCode, Json<serde_json::Value>)> {
    require_admin(&headers, &state).await?;

    if let Some(pool) = &state.db {
        let rows = sqlx::query(
            "SELECT tier, \"maxRequests\", max_images_per_album, max_albums, daily_tokens, updated_at FROM tier_limits ORDER BY tier",
        )
        .fetch_all(pool)
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

        let tiers: Vec<AdminTierLimits> = rows
            .into_iter()
            .map(|row| AdminTierLimits {
                tier: row.get::<String, _>("tier"),
                max_requests: i64::from(row.get::<i32, _>("maxRequests")),
                max_images_per_album: i64::from(row.get::<i32, _>("max_images_per_album")),
                max_albums: i64::from(row.get::<i32, _>("max_albums")),
                daily_tokens: i64::from(row.get::<i32, _>("daily_tokens")),
                updated_at: row.get::<DateTime<Utc>, _>("updated_at").timestamp_millis(),
            })
            .collect();

        return Ok(Json(AdminTierLimitsResponse { tiers }));
    }

    Ok(Json(AdminTierLimitsResponse { tiers: Vec::new() }))
}

/// Handler: update tier limits (admin only)
#[axum::debug_handler]
pub async fn update_tier_limits_admin(
    headers: HeaderMap,
    State(state): State<AppState>,
    Json(body): Json<UpdateTierLimitsRequest>,
) -> Result<Json<AdminTierLimits>, (StatusCode, Json<serde_json::Value>)> {
    require_admin(&headers, &state).await?;

    let tier = body.tier.trim().to_lowercase();
    if tier != "free" && tier != "pro" {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "Invalid tier. Must be 'free' or 'pro'",
        ));
    }

    if body.max_requests < 1 || body.max_images_per_album < 1 || body.max_albums < 1 {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "All limits must be at least 1",
        ));
    }

    if body.daily_tokens < -1 {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "Daily tokens must be -1 (unlimited) or 0 or greater",
        ));
    }

    if let Some(pool) = &state.db {
        let row = sqlx::query(
            "INSERT INTO tier_limits (tier, \"maxRequests\", max_images_per_album, max_albums, daily_tokens, updated_at) VALUES ($1, $2, $3, $4, $5, NOW()) ON CONFLICT (tier) DO UPDATE SET \"maxRequests\" = EXCLUDED.\"maxRequests\", max_images_per_album = EXCLUDED.max_images_per_album, max_albums = EXCLUDED.max_albums, daily_tokens = EXCLUDED.daily_tokens, updated_at = NOW() RETURNING tier, \"maxRequests\", max_images_per_album, max_albums, daily_tokens, updated_at",
        )
        .bind(&tier)
        .bind(body.max_requests)
        .bind(body.max_images_per_album)
        .bind(body.max_albums)
        .bind(body.daily_tokens)
        .fetch_one(pool)
        .await
        .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

        let max_requests_i32 = row.get::<i32, _>("maxRequests");
        let max_images_i32 = row.get::<i32, _>("max_images_per_album");
        let max_albums_i32 = row.get::<i32, _>("max_albums");
        let daily_tokens_i32 = row.get::<i32, _>("daily_tokens");

        state.tier_limits_cache.write().await.insert(
            tier,
            crate::state::CachedTierLimits {
                max_requests: max_requests_i32,
                max_images_per_album: max_images_i32,
                max_albums: max_albums_i32,
                daily_tokens: daily_tokens_i32,
            },
        );

        return Ok(Json(AdminTierLimits {
            tier: row.get::<String, _>("tier"),
            max_requests: i64::from(max_requests_i32),
            max_images_per_album: i64::from(max_images_i32),
            max_albums: i64::from(max_albums_i32),
            daily_tokens: i64::from(daily_tokens_i32),
            updated_at: row.get::<DateTime<Utc>, _>("updated_at").timestamp_millis(),
        }));
    }

    Err(err_resp(
        StatusCode::SERVICE_UNAVAILABLE,
        "Database unavailable",
    ))
}

/// Handler: DELETE /api/admin/users/:user_id - Permanently delete user account and cascaded data
#[axum::debug_handler]
pub async fn delete_user_by_id(
    headers: HeaderMap,
    Path(user_id): Path<String>,
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = require_admin(&headers, &state).await?;
    let target_id = user_id.trim();

    if target_id.is_empty() {
        return Err(err_resp(StatusCode::BAD_REQUEST, "User ID is required"));
    }
    if target_id == claims.sub {
        return Err(err_resp(
            StatusCode::BAD_REQUEST,
            "Cannot delete the currently authenticated admin account",
        ));
    }

    if let Some(pool) = &state.db {
        let row = sqlx::query("SELECT is_admin FROM users WHERE id = $1 LIMIT 1")
            .bind(target_id)
            .fetch_optional(pool)
            .await
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

        let Some(row) = row else {
            return Err(err_resp(StatusCode::NOT_FOUND, "User not found"));
        };

        if row.get::<bool, _>("is_admin") {
            return Err(err_resp(
                StatusCode::FORBIDDEN,
                "Administrator accounts cannot be deleted here",
            ));
        }

        sqlx::query("DELETE FROM users WHERE id = $1")
            .bind(target_id)
            .execute(pool)
            .await
            .map_err(|e| err_resp(StatusCode::INTERNAL_SERVER_ERROR, format!("Database error: {e}")))?;

        return Ok(Json(serde_json::json!({
            "deleted": true,
            "user_id": target_id
        })));
    }

    Err(err_resp(
        StatusCode::SERVICE_UNAVAILABLE,
        "Database unavailable",
    ))
}

/// Response: Supabase DB health & latency metrics for admin dashboard
#[derive(Debug, Serialize)]
pub struct AdminSystemHealth {
    pub connected: bool,
    pub latency_ms: u64,
    pub users_in_db: i64,
    pub region: String,
    pub checked_at: i64,
}

fn parse_db_region() -> String {
    let Ok(url) = env::var("DATABASE_URL") else {
        return "not-configured".to_string();
    };
    let after_at = url.split('@').nth(1).unwrap_or(url.as_str());
    let host = after_at.split([':', '/', '?']).next().unwrap_or("").trim();
    if let Some(prefix) = host.strip_suffix(".pooler.supabase.com") {
        if !prefix.is_empty() {
            return prefix.to_string();
        }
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

/// Handler: GET /api/admin/system-health
#[axum::debug_handler]
pub async fn get_system_health(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Result<Json<AdminSystemHealth>, (StatusCode, Json<serde_json::Value>)> {
    require_admin(&headers, &state).await?;

    let region = parse_db_region();
    let checked_at = Utc::now().timestamp_millis();

    if let Some(pool) = &state.db {
        let start = Instant::now();
        let count_res = sqlx::query_scalar::<_, i64>("SELECT COUNT(*)::bigint FROM users")
            .fetch_one(pool)
            .await;
        let latency_ms = start.elapsed().as_millis() as u64;

        if let Ok(users_in_db) = count_res {
            return Ok(Json(AdminSystemHealth {
                connected: true,
                latency_ms,
                users_in_db,
                region,
                checked_at,
            }));
        }
    }

    Ok(Json(AdminSystemHealth {
        connected: false,
        latency_ms: 0,
        users_in_db: 0,
        region,
        checked_at,
    }))
}

/// Handler router for admin endpoints
pub fn router() -> Router<AppState> {
    Router::new()
        .route("/login", post(admin_login))
        .route("/me", get(admin_me))
        .route("/system-health", get(get_system_health))
        .route("/users", get(list_users))
        .route("/users/details", get(get_user))
        .route("/users/:user_id/profile", get(get_user_profile_by_path))
        .route("/users/:user_id", delete(delete_user_by_id))
        .route("/users/tier", post(update_user_tier))
        .route("/users/block", post(block_user))
        .route("/admins", get(list_admins))
        .route("/payments", get(list_payments))
        .route("/payments/status", post(update_payment_status))
        .route(
            "/tier-limits",
            get(get_tier_limits_admin).post(update_tier_limits_admin),
        )
}
