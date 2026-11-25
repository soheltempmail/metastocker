use axum::{
    extract::{Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    routing::{get, post},
    Json, Router,
};
use chrono::{DateTime, Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use uuid::Uuid;

use crate::handlers::auth::{get_jwt_secret, verify_jwt, Claims};
use crate::state::AppState;

const TOKEN_QUOTA_COOKIE: &str = "taggen_token_jwt";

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
    pub daily_tokens: i32,
    pub is_unlimited: bool,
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

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TokenQuotaClaims {
    pub sub: String,
    pub tier: String,
    pub date: String,
    pub limit: i32,
    pub used: i32,
    pub exp: i64,
}

#[derive(Debug, Serialize)]
pub struct TokenQuotaResponse {
    pub token_jwt: String,
    pub allowed: bool,
    pub tier: String,
    pub daily_limit: i32,
    pub used: i32,
    pub remaining: i32,
    pub is_unlimited: bool,
    pub date: String,
}

#[derive(Debug, Deserialize)]
pub struct ConsumeTokenRequest {
    #[serde(default = "default_consume_count")]
    pub count: i32,
    pub token_jwt: Option<String>,
}

fn default_consume_count() -> i32 {
    1
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/profile", get(get_profile))
        .route("/tier-limits", get(get_tier_limits))
        .route("/token-quota", get(get_token_quota))
        .route("/token-quota/consume", post(consume_token_quota))
        .route("/api-keys", post(save_api_key).get(get_api_keys))
}

fn extract_claims(headers: &HeaderMap) -> Option<Claims> {
    headers
        .get("Authorization")
        .and_then(|h| h.to_str().ok())
        .and_then(|h| h.strip_prefix("Bearer "))
        .and_then(|token| verify_jwt(token).ok())
}

fn extract_user_id(headers: &HeaderMap) -> Option<String> {
    extract_claims(headers).map(|c| c.sub)
}

fn today_utc() -> String {
    Utc::now().format("%Y-%m-%d").to_string()
}

fn sign_token_quota_jwt(claims: &TokenQuotaClaims) -> Result<String, String> {
    let secret = get_jwt_secret();
    encode(
        &Header::default(),
        claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| e.to_string())
}

fn verify_token_quota_jwt(token: &str) -> Option<TokenQuotaClaims> {
    let secret = get_jwt_secret();
    decode::<TokenQuotaClaims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .ok()
    .map(|d| d.claims)
}

fn extract_quota_jwt_from_headers(headers: &HeaderMap, body_jwt: Option<&str>) -> Option<String> {
    if let Some(jwt) = body_jwt.map(str::trim).filter(|s| !s.is_empty()) {
        return Some(jwt.to_string());
    }
    if let Some(hdr) = headers.get("x-token-quota").and_then(|v| v.to_str().ok()) {
        let trimmed = hdr.trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_string());
        }
    }
    if let Some(cookie_hdr) = headers.get(header::COOKIE).and_then(|v| v.to_str().ok()) {
        for part in cookie_hdr.split(';') {
            let trimmed = part.trim();
            if let Some(val) = trimmed.strip_prefix(&format!("{TOKEN_QUOTA_COOKIE}=")) {
                if !val.is_empty() {
                    return Some(val.to_string());
                }
            }
        }
    }
    None
}

fn build_quota_response(claims: &TokenQuotaClaims, token_jwt: String) -> TokenQuotaResponse {
    let is_unlimited = claims.limit < 0;
    let remaining = if is_unlimited {
        -1
    } else {
        (claims.limit - claims.used).max(0)
    };

    TokenQuotaResponse {
        token_jwt,
        allowed: is_unlimited || remaining > 0,
        tier: claims.tier.clone(),
        daily_limit: claims.limit,
        used: claims.used,
        remaining,
        is_unlimited,
        date: claims.date.clone(),
    }
}

fn build_cookie_header(token_jwt: &str) -> HeaderMap {
    let mut out_headers = HeaderMap::new();
    let cookie = format!(
        "{TOKEN_QUOTA_COOKIE}={token_jwt}; Path=/; Max-Age={}; SameSite=Lax",
        60 * 60 * 24 * 7
    );
    if let Ok(val) = HeaderValue::from_str(&cookie) {
        out_headers.insert(header::SET_COOKIE, val);
    }
    out_headers
}

async fn resolve_tier_limits(state: &AppState, tier: &str) -> crate::state::CachedTierLimits {
    let key = if tier.eq_ignore_ascii_case("pro") {
        "pro".to_string()
    } else {
        "free".to_string()
    };

    if let Some(cached) = state.tier_limits_cache.read().await.get(&key).cloned() {
        return cached;
    }

    if let Some(pool) = &state.db {
        if let Ok(Some(row)) = sqlx::query(
            r#"SELECT "maxRequests", max_images_per_album, max_albums, daily_tokens FROM tier_limits WHERE tier = $1 LIMIT 1"#,
        )
        .bind(&key)
        .fetch_optional(pool)
        .await
        {
            let resolved = crate::state::CachedTierLimits {
                max_requests: row.get("maxRequests"),
                max_images_per_album: row.get("max_images_per_album"),
                max_albums: row.get("max_albums"),
                daily_tokens: row.get("daily_tokens"),
            };
            state
                .tier_limits_cache
                .write()
                .await
                .insert(key, resolved.clone());
            return resolved;
        }
    }

    let fallback = if key == "pro" {
        crate::state::CachedTierLimits {
            max_requests: 500,
            max_images_per_album: 500,
            max_albums: 25,
            daily_tokens: -1,
        }
    } else {
        crate::state::CachedTierLimits {
            max_requests: 60,
            max_images_per_album: 100,
            max_albums: 5,
            daily_tokens: 100,
        }
    };
    state
        .tier_limits_cache
        .write()
        .await
        .insert(key, fallback.clone());
    fallback
}

async fn resolve_daily_limit(state: &AppState, tier: &str) -> i32 {
    resolve_tier_limits(state, tier).await.daily_tokens
}

async fn get_token_quota(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<(HeaderMap, Json<TokenQuotaResponse>), (StatusCode, Json<UserError>)> {
    let auth = extract_claims(&headers);
    let (user_id, tier) = match auth {
        Some(c) => (c.sub, c.tier.to_lowercase()),
        None => ("guest".to_string(), "free".to_string()),
    };
    let today = today_utc();

    // Reuse existing valid signed quota JWT without hitting DB
    if let Some(existing_jwt) = extract_quota_jwt_from_headers(&headers, None) {
        if let Some(claims) = verify_token_quota_jwt(&existing_jwt) {
            if claims.sub == user_id && claims.tier == tier && claims.date == today {
                let out_headers = build_cookie_header(&existing_jwt);
                return Ok((out_headers, Json(build_quota_response(&claims, existing_jwt))));
            }
        }
    }

    let daily_limit = resolve_daily_limit(&state, &tier).await;
    let claims = TokenQuotaClaims {
        sub: user_id,
        tier,
        date: today,
        limit: daily_limit,
        used: 0,
        exp: (Utc::now() + Duration::days(2)).timestamp(),
    };
    let signed = sign_token_quota_jwt(&claims).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(UserError {
                error: format!("Failed to sign token quota JWT: {e}"),
            }),
        )
    })?;
    let out_headers = build_cookie_header(&signed);
    Ok((out_headers, Json(build_quota_response(&claims, signed))))
}

async fn consume_token_quota(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<ConsumeTokenRequest>,
) -> Result<(HeaderMap, Json<TokenQuotaResponse>), (StatusCode, Json<TokenQuotaResponse>)> {
    let auth = extract_claims(&headers);
    let (user_id, tier) = match auth {
        Some(c) => (c.sub, c.tier.to_lowercase()),
        None => ("guest".to_string(), "free".to_string()),
    };
    let today = today_utc();
    let amount = body.count.max(1);

    // Resolve current signed quota JWT (zero DB hits when valid!)
    let mut claims = extract_quota_jwt_from_headers(&headers, body.token_jwt.as_deref())
        .and_then(|jwt| verify_token_quota_jwt(&jwt))
        .filter(|c| c.sub == user_id && c.tier == tier && c.date == today);

    if claims.is_none() {
        let daily_limit = resolve_daily_limit(&state, &tier).await;
        claims = Some(TokenQuotaClaims {
            sub: user_id,
            tier,
            date: today,
            limit: daily_limit,
            used: 0,
            exp: (Utc::now() + Duration::days(2)).timestamp(),
        });
    }

    let mut current = claims.expect("initialized claims");
    let is_unlimited = current.limit < 0;

    if !is_unlimited && current.used + amount > current.limit {
        let existing_jwt = sign_token_quota_jwt(&current).unwrap_or_default();
        return Err((
            StatusCode::TOO_MANY_REQUESTS,
            Json(build_quota_response(&current, existing_jwt)),
        ));
    }

    current.used += amount;
    let next_jwt = sign_token_quota_jwt(&current).unwrap_or_default();
    let out_headers = build_cookie_header(&next_jwt);
    Ok((out_headers, Json(build_quota_response(&current, next_jwt))))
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
) -> (HeaderMap, Json<TierLimits>) {
    let tier_name = if query
        .tier
        .as_deref()
        .is_some_and(|t| t.eq_ignore_ascii_case("pro"))
    {
        "pro"
    } else {
        "free"
    };

    let cached = resolve_tier_limits(&state, tier_name).await;
    let mut headers = HeaderMap::new();
    headers.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=60, s-maxage=300, stale-while-revalidate=600"),
    );

    (
        headers,
        Json(TierLimits {
            tier: tier_name.to_string(),
            max_images_per_album: cached.max_images_per_album.max(1) as usize,
            max_keys: if tier_name == "pro" { 25 } else { 5 },
            hourly_request_limit: cached.max_requests.max(1) as usize,
            daily_tokens: cached.daily_tokens,
            is_unlimited: cached.daily_tokens < 0,
        }),
    )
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
            "INSERT INTO api_keys (id, user_id, provider, key, gmail, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())",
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
            "SELECT id, provider, created_at FROM api_keys WHERE user_id = $1 ORDER BY created_at DESC",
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
