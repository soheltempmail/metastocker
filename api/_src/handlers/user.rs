use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use uuid::Uuid;

use crate::handlers::auth::verify_jwt;
use crate::state::AppState;

#[derive(Debug, Serialize)]
pub struct UserProfile {
    pub user_id: String,
    pub email: String,
    pub tier: String,
    pub created_at: i64,
}

#[derive(Debug, Serialize)]
pub struct TierLimits {
    pub tier: String,
    pub max_images_per_album: usize,
    pub max_keys: usize,
    pub hourly_request_limit: usize,
}

#[derive(Debug, Deserialize)]
pub struct SaveApiKeyRequest {
    pub provider: String,
    pub key: String,
    pub gmail: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ApiKeyInfo {
    pub id: String,
    pub provider: String,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct UserError {
    pub error: String,
}

#[derive(Debug, Deserialize)]
pub struct TierQuery {
    pub tier: Option<String>,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/profile", get(get_profile))
        .route("/tier-limits", get(get_tier_limits))
        .route("/api-keys", post(save_api_key).get(get_api_keys))
}

fn extract_user_id(headers: &HeaderMap) -> Option<String> {
    headers
        .get("Authorization")
        .and_then(|h| h.to_str().ok())
        .and_then(|h| h.strip_prefix("Bearer "))
        .and_then(|token| verify_jwt(token).ok())
        .map(|c| c.sub)
}

async fn get_profile(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<UserProfile>, (StatusCode, Json<UserError>)> {
    let user_id = extract_user_id(&headers).unwrap_or_else(|| "guest-user".to_string());

    if let Some(pool) = &state.db {
        let user = sqlx::query("SELECT id, email, tier, created_at FROM users WHERE id = $1 LIMIT 1")
            .bind(&user_id)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten();

        if let Some(row) = user {
            let id: String = row.get("id");
            let email: Option<String> = row.get("email");
            let tier: String = row.get("tier");
            let created_at: DateTime<Utc> = row.get("created_at");

            return Ok(Json(UserProfile {
                user_id: id,
                email: email.unwrap_or_default(),
                tier,
                created_at: created_at.timestamp_millis(),
            }));
        }
    }

    Ok(Json(UserProfile {
        user_id,
        email: "user@taggen.local".to_string(),
        tier: "free".to_string(),
        created_at: 0,
    }))
}

async fn get_tier_limits(
    State(state): State<AppState>,
    Query(query): Query<TierQuery>,
) -> Json<TierLimits> {
    let tier_name = query.tier.unwrap_or_else(|| "free".to_string());

    if let Some(pool) = &state.db {
        let limit = sqlx::query(
            r#"SELECT tier, "maxRequests", max_images_per_album, max_albums FROM tier_limits WHERE tier = $1 LIMIT 1"#
        )
        .bind(&tier_name)
        .fetch_optional(pool)
        .await
        .ok()
        .flatten();

        if let Some(row) = limit {
            let tier: String = row.get("tier");
            let max_images: i32 = row.get("max_images_per_album");
            let max_requests: i32 = row.get("maxRequests");

            return Json(TierLimits {
                tier,
                max_images_per_album: max_images as usize,
                max_keys: 5,
                hourly_request_limit: max_requests as usize,
            });
        }
    }

    // Default limits
    if tier_name == "pro" {
        Json(TierLimits {
            tier: "pro".to_string(),
            max_images_per_album: 500,
            max_keys: 25,
            hourly_request_limit: 500,
        })
    } else {
        Json(TierLimits {
            tier: "free".to_string(),
            max_images_per_album: 100,
            max_keys: 5,
            hourly_request_limit: 60,
        })
    }
}

async fn save_api_key(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<SaveApiKeyRequest>,
) -> Result<Json<ApiKeyInfo>, (StatusCode, Json<UserError>)> {
    let user_id = extract_user_id(&headers).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(UserError {
                error: "Unauthorized".to_string(),
            }),
        )
    })?;

    let key_id = Uuid::new_v4().to_string();

    if let Some(pool) = &state.db {
        sqlx::query(
            "INSERT INTO api_keys (id, user_id, provider, key, gmail, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())"
        )
        .bind(&key_id)
        .bind(&user_id)
        .bind(&body.provider)
        .bind(&body.key)
        .bind(&body.gmail)
        .execute(pool)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(UserError {
                    error: format!("Database error: {}", e),
                }),
            )
        })?;
    }

    Ok(Json(ApiKeyInfo {
        id: key_id,
        provider: body.provider,
        created_at: chrono::Utc::now().to_rfc3339(),
    }))
}

async fn get_api_keys(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<ApiKeyInfo>>, (StatusCode, Json<UserError>)> {
    let user_id = extract_user_id(&headers).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(UserError {
                error: "Unauthorized".to_string(),
            }),
        )
    })?;

    if let Some(pool) = &state.db {
        let rows = sqlx::query(
            "SELECT id, provider, created_at FROM api_keys WHERE user_id = $1 ORDER BY created_at DESC"
        )
        .bind(&user_id)
        .fetch_all(pool)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(UserError {
                    error: format!("Database error: {}", e),
                }),
            )
        })?;

        let list = rows
            .into_iter()
            .map(|row| {
                let id: String = row.get("id");
                let provider: String = row.get("provider");
                let created_at: DateTime<Utc> = row.get("created_at");
                ApiKeyInfo {
                    id,
                    provider,
                    created_at: created_at.to_rfc3339(),
                }
            })
            .collect();

        return Ok(Json(list));
    }

    Ok(Json(Vec::new()))
}
