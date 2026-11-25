use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use sqlx::Row;

use crate::handlers::auth::verify_jwt;
use crate::state::AppState;

/// Request: update user tier
#[derive(Debug, Deserialize)]
pub struct TierUpdateRequest {
    #[serde(default)]
    pub tier: String,
}

/// Request: block/unblock a user
#[derive(Debug, Deserialize)]
pub struct BlockUserRequest {
    pub is_blocked: bool,
    #[serde(default)]
    pub block_reason: Option<String>,
}

/// Response: user summary for admin view
#[derive(Debug, Serialize)]
pub struct AdminUserSummary {
    pub id: String,
    pub email: String,
    pub name: Option<String>,
    pub tier: String,
    pub is_admin: bool,
    pub is_blocked: bool,
    pub created_at: i64,
    pub blocked_until: Option<i64>,
}

/// Response: full user details for admin
#[derive(Debug, Serialize)]
pub struct AdminUserDetails {
    pub id: String,
    pub email: String,
    pub name: Option<String>,
    /// Optional phone number (may be PII, handle carefully)
    pub phone: Option<String>,
    pub tier: String,
    pub is_admin: bool,
    pub is_blocked: bool,
    pub block_reason: Option<String>,
    pub block_days: Option<i32>,
    pub blocked_until: Option<i64>,
    pub has_seen_pro_modal: bool,
    pub has_seen_free_modal: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

/// Response: tier limits overview
#[derive(Debug, Serialize)]
pub struct AdminTierLimits {
    pub tier: String,
    pub max_requests: i64,
    pub max_images_per_album: i64,
    pub max_albums: i64,
    pub updated_at: i64,
}

/// Response: all tier limits
#[derive(Debug, Serialize)]
pub struct AdminTierLimitsResponse {
    pub tiers: Vec<AdminTierLimits>,
}

/// Extract user ID from JWT auth header
fn extract_user_id(headers: &HeaderMap) -> Option<String> {
    headers
        .get("Authorization")
        .and_then(|h| h.to_str().ok())
        .and_then(|h| h.strip_prefix("Bearer "))
        .and_then(|token| verify_jwt(token).ok())
        .map(|c| c.sub)
}

/// Handler: list all users (admin only)
#[axum::debug_handler]
pub async fn list_users(
    State(state): State<AppState>,
) -> Result<Json<Vec<AdminUserSummary>>, (StatusCode, Json<serde_json::Value>)> {
    if let Some(pool) = &state.db {
        let rows = sqlx::query(
            "SELECT id, email, name, tier, is_admin, is_blocked, created_at, blocked_until FROM users ORDER BY created_at DESC",
        )
        .fetch_all(pool)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Database error: {e}") })),
            )
        })?;

        let users: Vec<AdminUserSummary> = rows
            .into_iter()
            .map(|row| AdminUserSummary {
                id: row.get::<String, _>("id"),
                email: row.get::<String, _>("email"),
                name: row.get::<Option<String>, _>("name"),
                tier: row.get::<String, _>("tier"),
                is_admin: row.get::<bool, _>("is_admin"),
                is_blocked: row.get::<bool, _>("is_blocked"),
                created_at: row.get::<chrono::DateTime<Utc>, _>("created_at").timestamp_millis(),
                blocked_until: row.get::<Option<chrono::DateTime<Utc>>, _>("blocked_until").map(|dt| dt.timestamp_millis()),
            })
            .collect();

        return Ok(Json(users));
    }

    Ok(Json(Vec::new()))
}

/// Handler: get user details by ID (admin only)
#[axum::debug_handler]
pub async fn get_user(
    headers: HeaderMap,
    State(state): State<AppState>,
) -> Result<Json<AdminUserDetails>, (StatusCode, Json<serde_json::Value>)> {
    let user_id = extract_user_id(&headers).unwrap_or_else(|| "guest-user".to_string());

    if let Some(pool) = &state.db {
        let row = sqlx::query(
            "SELECT id, email, name, phone, tier, is_admin, is_blocked, block_reason, block_days, blocked_until, has_seen_pro_modal, has_seen_free_modal, created_at, updated_at FROM users WHERE id = $1 LIMIT 1",
        )
        .bind(&user_id)
        .fetch_optional(pool)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Database error: {e}") })),
            )
        })?;

        if let Some(row) = row {
            return Ok(Json(AdminUserDetails {
                id: row.get::<String, _>("id"),
                email: row.get::<String, _>("email"),
                name: row.get::<Option<String>, _>("name"),
                phone: row.get::<Option<String>, _>("phone"),
                tier: row.get::<String, _>("tier"),
                is_admin: row.get::<bool, _>("is_admin"),
                is_blocked: row.get::<bool, _>("is_blocked"),
                block_reason: row.get::<Option<String>, _>("block_reason"),
                block_days: row.get::<Option<i32>, _>("block_days"),
                blocked_until: row.get::<Option<chrono::DateTime<Utc>>, _>("blocked_until").map(|dt| dt.timestamp_millis()),
                has_seen_pro_modal: row.get::<bool, _>("has_seen_pro_modal"),
                has_seen_free_modal: row.get::<bool, _>("has_seen_free_modal"),
                created_at: row.get::<chrono::DateTime<Utc>, _>("created_at").timestamp_millis(),
                updated_at: row.get::<chrono::DateTime<Utc>, _>("updated_at").timestamp_millis(),
            }));
        }
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": "User not found" })),
    ))
}

/// Handler: update user tier (admin only)
#[axum::debug_handler]
pub async fn update_user_tier(
    headers: HeaderMap,
    State(state): State<AppState>,
    Json(body): Json<TierUpdateRequest>,
) -> Result<Json<AdminUserSummary>, (StatusCode, Json<serde_json::Value>)> {
    let user_id = extract_user_id(&headers).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "error": "Unauthorized" })),
        )
    })?;

    let tier = body.tier.trim().to_lowercase();
    if tier != "free" && tier != "pro" {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Invalid tier. Must be 'free' or 'pro'" })),
        ));
    }

    if let Some(pool) = &state.db {
        let result = sqlx::query(
            "UPDATE users SET tier = $1, updated_at = NOW() WHERE id = $2 RETURNING id, email, name, tier, is_admin, is_blocked, created_at, blocked_until",
        )
        .bind(&tier)
        .bind(&user_id)
        .fetch_optional(pool)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Database error: {e}") })),
            )
        })?;

        if let Some(row) = result {
            return Ok(Json(AdminUserSummary {
                id: row.get::<String, _>("id"),
                email: row.get::<String, _>("email"),
                name: row.get::<Option<String>, _>("name"),
                tier: row.get::<String, _>("tier"),
                is_admin: row.get::<bool, _>("is_admin"),
                is_blocked: row.get::<bool, _>("is_blocked"),
                created_at: row.get::<chrono::DateTime<Utc>, _>("created_at").timestamp_millis(),
                blocked_until: row.get::<Option<chrono::DateTime<Utc>>, _>("blocked_until").map(|dt| dt.timestamp_millis()),
            }));
        }
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": "User not found" })),
    ))
}

/// Handler: block/unblock a user (admin only)
#[axum::debug_handler]
pub async fn block_user(
    headers: HeaderMap,
    State(state): State<AppState>,
    Json(body): Json<BlockUserRequest>,
) -> Result<Json<AdminUserSummary>, (StatusCode, Json<serde_json::Value>)> {
    let user_id = extract_user_id(&headers).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "error": "Unauthorized" })),
        )
    })?;

    let now = Utc::now();
    let blocked_until: Option<i64> = if body.is_blocked {
        // Block for 30 days by default
        let thirty_days_secs: i64 = 30 * 24 * 60 * 60;
        Some((now.timestamp() + thirty_days_secs) * 1000)
    } else {
        None
    };

    if let Some(pool) = &state.db {
        let result = sqlx::query(
            "UPDATE users SET is_blocked = $1, block_reason = $2, blocked_until = $3, updated_at = NOW() WHERE id = $4 RETURNING id, email, name, tier, is_admin, is_blocked, created_at, blocked_until",
        )
        .bind(&body.is_blocked)
        .bind(&body.block_reason)
        .bind(&blocked_until)
        .bind(&user_id)
        .fetch_optional(pool)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Database error: {e}") })),
            )
        })?;

        if let Some(row) = result {
            return Ok(Json(AdminUserSummary {
                id: row.get::<String, _>("id"),
                email: row.get::<String, _>("email"),
                name: row.get::<Option<String>, _>("name"),
                tier: row.get::<String, _>("tier"),
                is_admin: row.get::<bool, _>("is_admin"),
                is_blocked: row.get::<bool, _>("is_blocked"),
                created_at: row.get::<chrono::DateTime<Utc>, _>("created_at").timestamp_millis(),
                blocked_until: row.get::<Option<chrono::DateTime<Utc>>, _>("blocked_until").map(|dt| dt.timestamp_millis()),
            }));
        }
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": "User not found" })),
    ))
}

/// Handler: list all admins
#[axum::debug_handler]
pub async fn list_admins(
    State(state): State<AppState>,
) -> Result<Json<Vec<AdminUserSummary>>, (StatusCode, Json<serde_json::Value>)> {
    if let Some(pool) = &state.db {
        let rows = sqlx::query(
            "SELECT id, email, name, tier, is_admin, is_blocked, created_at, blocked_until FROM users WHERE is_admin = TRUE ORDER BY created_at DESC",
        )
        .fetch_all(pool)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Database error: {e}") })),
            )
        })?;

        let admins: Vec<AdminUserSummary> = rows
            .into_iter()
            .map(|row| AdminUserSummary {
                id: row.get::<String, _>("id"),
                email: row.get::<String, _>("email"),
                name: row.get::<Option<String>, _>("name"),
                tier: row.get::<String, _>("tier"),
                is_admin: row.get::<bool, _>("is_admin"),
                is_blocked: row.get::<bool, _>("is_blocked"),
                created_at: row.get::<chrono::DateTime<Utc>, _>("created_at").timestamp_millis(),
                blocked_until: row.get::<Option<chrono::DateTime<Utc>>, _>("blocked_until").map(|dt| dt.timestamp_millis()),
            })
            .collect();

        return Ok(Json(admins));
    }

    Ok(Json(Vec::new()))
}

/// Handler: get tier limits overview
#[axum::debug_handler]
pub async fn get_tier_limits_admin(
    State(state): State<AppState>,
) -> Result<Json<AdminTierLimitsResponse>, (StatusCode, Json<serde_json::Value>)> {
    if let Some(pool) = &state.db {
        let rows = sqlx::query(
            "SELECT tier, \"maxRequests\", max_images_per_album, max_albums, updated_at FROM tier_limits ORDER BY tier",
        )
        .fetch_all(pool)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Database error: {e}") })),
            )
        })?;

        let tiers: Vec<AdminTierLimits> = rows
            .into_iter()
            .map(|row| AdminTierLimits {
                tier: row.get::<String, _>("tier"),
                max_requests: row.get::<i64, _>("maxRequests"),
                max_images_per_album: row.get::<i64, _>("max_images_per_album"),
                max_albums: row.get::<i64, _>("max_albums"),
                updated_at: row.get::<chrono::DateTime<Utc>, _>("updated_at").timestamp_millis(),
            })
            .collect();

        return Ok(Json(AdminTierLimitsResponse { tiers }));
    }

    Ok(Json(AdminTierLimitsResponse { tiers: Vec::new() }))
}

/// Handler router for admin endpoints
pub fn router() -> Router<AppState> {
    Router::new()
        .route("/users", get(list_users))
        .route("/users/details", get(get_user))
        .route("/users/tier", post(update_user_tier))
        .route("/users/block", post(block_user))
        .route("/admins", get(list_admins))
        .route("/tier-limits", get(get_tier_limits_admin))
}