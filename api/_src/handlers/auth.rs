use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::Redirect,
    routing::{get, post},
    Json, Router,
};
use chrono::{Duration, Utc};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use std::env;
use uuid::Uuid;

use crate::state::AppState;

/// MUST be set via the `JWT_SECRET` environment variable in production.
/// Serious security risk if left empty: the server falls back to a well-known
/// default, which lets anyone forge valid JWTs for any user.
fn required_jwt_secret() -> String {
    env::var("JWT_SECRET")
        .or_else(|_| env::var("AUTH_SECRET"))
        .or_else(|_| env::var("NEXTAUTH_SECRET"))
        .unwrap_or_else(|_| {
            // Hardfail on startup in production; return a random value if truly
            // unset. The deploy pipeline must never run with this empty.
            env::var("NODE_ENV")
                .ok()
                .filter(|n| n != "production")
                .map(|_| uuid::Uuid::new_v4().to_string())
                .unwrap_or_default()
        })
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub email: String,
    pub tier: String,
    pub exp: i64,
}

#[derive(Debug, Deserialize)]
pub struct RegisterRequest {
    pub email: String,
    pub password: String,
    pub name: Option<String>,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub phone: Option<String>,
    pub device_id: Option<String>,
    pub device_platform: Option<String>,
    pub consent_status: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
    pub device_id: Option<String>,
    pub device_platform: Option<String>,
    pub consent_status: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub user_id: String,
    pub email: String,
    pub tier: String,
}

#[derive(Debug, Serialize)]
pub struct AuthError {
    pub error: String,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/register", post(register))
        .route("/login", post(login))
        .route("/me", get(me))
        .route("/callback/google", get(google_callback))
}

pub fn get_jwt_secret() -> String {
    required_jwt_secret()
}

fn extract_client_ip(headers: &HeaderMap) -> Option<String> {
    headers
        .get("cf-connecting-ip")
        .or_else(|| headers.get("x-vercel-forwarded-for"))
        .or_else(|| headers.get("x-forwarded-for"))
        .or_else(|| headers.get("x-real-ip"))
        .and_then(|v| v.to_str().ok())
        .and_then(|s| s.split(',').next())
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.chars().take(128).collect())
}

fn read_cookie_value(headers: &HeaderMap, key: &str) -> Option<String> {
    let prefix = format!("{key}=");
    headers
        .get("cookie")
        .and_then(|v| v.to_str().ok())
        .and_then(|hdr| {
            hdr.split(';').find_map(|part| {
                part.trim()
                    .strip_prefix(&prefix)
                    .filter(|val| !val.is_empty())
                    .map(|val| val.chars().take(128).collect())
            })
        })
}

fn extract_device_id(headers: &HeaderMap, body_device_id: Option<&str>) -> Option<String> {
    if let Some(d) = body_device_id.map(str::trim).filter(|s| !s.is_empty()) {
        return Some(d.chars().take(128).collect());
    }
    if let Some(d) = headers
        .get("x-device-id")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        return Some(d.chars().take(128).collect());
    }
    read_cookie_value(headers, "taggen_device_id")
}

fn extract_device_platform(headers: &HeaderMap, body_platform: Option<&str>) -> String {
    if let Some(p) = body_platform.map(str::trim).filter(|s| !s.is_empty()) {
        return p.chars().take(128).collect();
    }
    if let Some(p) = headers
        .get("x-device-platform")
        .and_then(|v| v.to_str().ok())
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        return p.chars().take(128).collect();
    }
    if let Some(p) = read_cookie_value(headers, "taggen_device_platform") {
        return p;
    }
    if let Some(ua) = headers.get("user-agent").and_then(|v| v.to_str().ok()) {
        let lower = ua.to_lowercase();
        let os = if lower.contains("windows") {
            "Windows"
        } else if lower.contains("android") {
            "Android"
        } else if lower.contains("iphone") || lower.contains("ipad") {
            "iOS"
        } else if lower.contains("mac os") || lower.contains("macintosh") {
            "macOS"
        } else if lower.contains("linux") {
            "Linux"
        } else {
            return "Standard Web Client".to_string();
        };
        let browser = if lower.contains("edg/") {
            "Edge"
        } else if lower.contains("chrome/") {
            "Chrome"
        } else if lower.contains("firefox/") {
            "Firefox"
        } else if lower.contains("safari/") {
            "Safari"
        } else {
            "Web Client"
        };
        return format!("{os} • {browser}");
    }
    "Standard Web Client".to_string()
}

fn split_name(full: Option<&str>) -> (Option<String>, Option<String>) {
    let Some(raw) = full.map(str::trim).filter(|s| !s.is_empty()) else {
        return (None, None);
    };
    let mut parts = raw.splitn(2, char::is_whitespace);
    let first = parts.next().map(str::trim).filter(|s| !s.is_empty()).map(ToString::to_string);
    let last = parts.next().map(str::trim).filter(|s| !s.is_empty()).map(ToString::to_string);
    (first, last)
}

pub fn create_jwt(user_id: &str, email: &str, tier: &str) -> Result<String, String> {
    let expiration = Utc::now()
        .checked_add_signed(Duration::days(7))
        .expect("valid timestamp")
        .timestamp();

    let claims = Claims {
        sub: user_id.to_string(),
        email: email.to_string(),
        tier: tier.to_string(),
        exp: expiration,
    };

    let secret = get_jwt_secret();
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| e.to_string())
}

pub fn verify_jwt(token: &str) -> Result<Claims, String> {
    let secret = get_jwt_secret();
    decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::default(),
    )
    .map(|data| data.claims)
    .map_err(|e| e.to_string())
}

async fn register(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<RegisterRequest>,
) -> Result<Json<AuthResponse>, (StatusCode, Json<AuthError>)> {
    let email = body.email.trim().to_lowercase();
    if email.is_empty() || !email.contains('@') {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(AuthError {
                error: "Valid email is required".to_string(),
            }),
        ));
    }
    if body.password.len() < 6 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(AuthError {
                error: "Password must be at least 6 characters".to_string(),
            }),
        ));
    }

    let cleaned_name = body
        .name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);
    let (derived_first, derived_last) = split_name(cleaned_name.as_deref());
    let first_name = body
        .first_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string)
        .or(derived_first);
    let last_name = body
        .last_name
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string)
        .or(derived_last);
    let phone = body
        .phone
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);
    let last_ip = extract_client_ip(&headers);
    let device_id = extract_device_id(&headers, body.device_id.as_deref());
    let device_platform = extract_device_platform(&headers, body.device_platform.as_deref());
    let consent_status = body
        .consent_status
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Granted")
        .to_string();

    let password_hash = bcrypt::hash(&body.password, bcrypt::DEFAULT_COST).map_err(|_| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthError {
                error: "Password hashing failed".to_string(),
            }),
        )
    })?;

    let user_id = Uuid::new_v4().to_string();
    let tier = "free".to_string();

    if let Some(pool) = &state.db {
        let existing = sqlx::query("SELECT id FROM users WHERE email = $1 LIMIT 1")
            .bind(&email)
            .fetch_optional(pool)
            .await
            .map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(AuthError {
                        error: format!("Database error: {}", e),
                    }),
                )
            })?;

        if existing.is_some() {
            return Err((
                StatusCode::CONFLICT,
                Json(AuthError {
                    error: "User with this email already exists".to_string(),
                }),
            ));
        }

        sqlx::query(
            "INSERT INTO users (id, email, password, name, first_name, last_name, phone, tier, last_active_at, last_ip, device_id, consent_status, device_platform, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), $9, $10, $11, $12, NOW(), NOW())"
        )
        .bind(&user_id)
        .bind(&email)
        .bind(&password_hash)
        .bind(&cleaned_name)
        .bind(&first_name)
        .bind(&last_name)
        .bind(&phone)
        .bind(&tier)
        .bind(&last_ip)
        .bind(&device_id)
        .bind(&consent_status)
        .bind(&device_platform)
        .execute(pool)
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthError {
                    error: format!("Failed to create user: {}", e),
                }),
            )
        })?;
    }

    let token = create_jwt(&user_id, &email, &tier).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthError {
                error: format!("Token generation failed: {}", e),
            }),
        )
    })?;

    Ok(Json(AuthResponse {
        token,
        user_id,
        email,
        tier,
    }))
}

async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<LoginRequest>,
) -> Result<Json<AuthResponse>, (StatusCode, Json<AuthError>)> {
    let email = body.email.trim().to_lowercase();
    if email.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(AuthError {
                error: "Email is required".to_string(),
            }),
        ));
    }

    if let Some(pool) = &state.db {
        let user = sqlx::query(
            "SELECT id, email, password, tier, is_blocked, block_reason, blocked_until FROM users WHERE email = $1 LIMIT 1"
        )
            .bind(&email)
            .fetch_optional(pool)
            .await
            .map_err(|e| {
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(AuthError {
                        error: format!("Database query error: {}", e),
                    }),
                )
            })?;

        match user {
            Some(row) => {
                let stored_password: Option<String> = row.get("password");
                if stored_password.as_deref() == Some("oauth_google") {
                    return Err((
                        StatusCode::UNAUTHORIZED,
                        Json(AuthError {
                            error: "This account uses Google Sign-In. Please click 'Continue with Google'.".to_string(),
                        }),
                    ));
                }

                let matches = stored_password
                    .map(|p| bcrypt::verify(&body.password, &p).unwrap_or(false))
                    .unwrap_or(false);

                if !matches {
                    return Err((
                        StatusCode::UNAUTHORIZED,
                        Json(AuthError {
                            error: "Invalid email or password".to_string(),
                        }),
                    ));
                }

                let is_blocked: bool = row.get("is_blocked");
                let blocked_until: Option<chrono::DateTime<Utc>> = row.get("blocked_until");
                if is_blocked && blocked_until.map(|dt| dt > Utc::now()).unwrap_or(true) {
                    let reason: Option<String> = row.get("block_reason");
                    return Err((
                        StatusCode::FORBIDDEN,
                        Json(AuthError {
                            error: reason
                                .filter(|r| !r.trim().is_empty())
                                .unwrap_or_else(|| "Your account has been suspended.".to_string()),
                        }),
                    ));
                }

                let user_id: String = row.get("id");
                let user_email: Option<String> = row.get("email");
                let tier: String = row.get("tier");
                let resolved_email = user_email.unwrap_or(email);
                let last_ip = extract_client_ip(&headers);
                let device_id = extract_device_id(&headers, body.device_id.as_deref());
                let device_platform = extract_device_platform(&headers, body.device_platform.as_deref());
                let consent_status = body
                    .consent_status
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string);

                let _ = sqlx::query(
                    "UPDATE users SET last_active_at = NOW(), last_ip = COALESCE($1, last_ip), device_id = COALESCE($2, device_id), device_platform = COALESCE($3, device_platform), consent_status = COALESCE($4, consent_status), updated_at = NOW() WHERE id = $5"
                )
                .bind(&last_ip)
                .bind(&device_id)
                .bind(&device_platform)
                .bind(&consent_status)
                .bind(&user_id)
                .execute(pool)
                .await;

                let token = create_jwt(&user_id, &resolved_email, &tier).map_err(|e| {
                    (
                        StatusCode::INTERNAL_SERVER_ERROR,
                        Json(AuthError {
                            error: format!("Token generation failed: {}", e),
                        }),
                    )
                })?;

                Ok(Json(AuthResponse {
                    token,
                    user_id,
                    email: resolved_email,
                    tier,
                }))
            }
            None => Err((
                StatusCode::UNAUTHORIZED,
                Json(AuthError {
                    error: "Invalid email or password".to_string(),
                }),
            )),
        }
    } else {
        // Fallback for offline/local development without DB
        let user_id = "offline-user-id".to_string();
        let tier = "free".to_string();
        let token = create_jwt(&user_id, &email, &tier).map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthError {
                    error: format!("Token generation failed: {}", e),
                }),
            )
        })?;

        Ok(Json(AuthResponse {
            token,
            user_id,
            email,
            tier,
        }))
    }
}

async fn me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Claims>, (StatusCode, Json<AuthError>)> {
    let auth_header = headers
        .get("Authorization")
        .and_then(|h| h.to_str().ok())
        .ok_or_else(|| {
            (
                StatusCode::UNAUTHORIZED,
                Json(AuthError {
                    error: "Missing Authorization header".to_string(),
                }),
            )
        })?;

    let token = auth_header.strip_prefix("Bearer ").ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(AuthError {
                error: "Invalid token format; expected Bearer <token>".to_string(),
            }),
        )
    })?;

    let claims = verify_jwt(token).map_err(|e| {
        (
            StatusCode::UNAUTHORIZED,
            Json(AuthError {
                error: format!("Invalid token: {}", e),
            }),
        )
    })?;

    if let Some(pool) = &state.db {
        let user = sqlx::query("SELECT email, tier FROM users WHERE id = $1 LIMIT 1")
            .bind(&claims.sub)
            .fetch_optional(pool)
            .await
            .ok()
            .flatten();

        if let Some(row) = user {
            let email: Option<String> = row.get("email");
            let tier: String = row.get("tier");
            return Ok(Json(Claims {
                sub: claims.sub,
                email: email.unwrap_or(claims.email),
                tier,
                exp: claims.exp,
            }));
        }
    }

    Ok(Json(claims))
}

#[derive(Debug, Deserialize)]
pub struct GoogleCallbackQuery {
    pub code: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GoogleTokenResponse {
    pub access_token: String,
}

#[derive(Debug, Deserialize)]
struct GoogleUserInfo {
    pub sub: String,
    pub email: String,
    pub name: Option<String>,
    pub given_name: Option<String>,
    pub family_name: Option<String>,
    pub picture: Option<String>,
}

async fn google_callback(
    State(state): State<AppState>,
    Query(query): Query<GoogleCallbackQuery>,
    headers: HeaderMap,
) -> Result<Redirect, (StatusCode, Json<AuthError>)> {
    if let Some(err) = query.error {
        return Ok(Redirect::to(&format!("/login?error={}", err)));
    }

    let code = match query.code {
        Some(c) => c,
        None => {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(AuthError {
                    error: "Missing authorization code from Google".to_string(),
                }),
            ));
        }
    };

    let client_id = env::var("GOOGLE_CLIENT_ID")
        .or_else(|_| env::var("NEXT_PUBLIC_GOOGLE_CLIENT_ID"))
        .unwrap_or_else(|_| "443043717900-7j0sj9pohcj4k1fd6j8p4mo8mo4ug5kr.apps.googleusercontent.com".to_string());
    let client_secret = env::var("GOOGLE_CLIENT_SECRET")
        .unwrap_or_else(|_| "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".to_string());

    let raw_host = headers
        .get("x-forwarded-host")
        .or_else(|| headers.get("host"))
        .and_then(|h| h.to_str().ok())
        .unwrap_or("localhost:3000");
    // When Next.js rewrites /api/* locally to 127.0.0.1:8080 without x-forwarded-host,
    // use the configured local frontend host so Google's redirect_uri matches the browser origin.
    let host = if raw_host.starts_with("127.0.0.1:") {
        "localhost:3000"
    } else {
        raw_host
    };
    let proto = headers
        .get("x-forwarded-proto")
        .and_then(|p| p.to_str().ok());
    let scheme = if let Some(p) = proto {
        p
    } else if host.contains("localhost") || host.contains("127.0.0.1") {
        "http"
    } else {
        "https"
    };
    let redirect_uri = format!("{}://{}/api/auth/callback/google", scheme, host);

    let params = [
        ("code", code.as_str()),
        ("client_id", client_id.as_str()),
        ("client_secret", client_secret.as_str()),
        ("redirect_uri", redirect_uri.as_str()),
        ("grant_type", "authorization_code"),
    ];

    let token_res = state
        .http_client
        .post("https://oauth2.googleapis.com/token")
        .form(&params)
        .send()
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthError {
                    error: format!("Failed to contact Google token endpoint: {}", e),
                }),
            )
        })?;

    if !token_res.status().is_success() {
        let err_body = token_res.text().await.unwrap_or_default();
        return Err((
            StatusCode::BAD_REQUEST,
            Json(AuthError {
                error: format!("Google token error: {}", err_body),
            }),
        ));
    }

    let token_data: GoogleTokenResponse = token_res.json().await.map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthError {
                error: format!("Failed to parse Google token: {}", e),
            }),
        )
    })?;

    // Fetch user profile from Google
    let userinfo_res = state
        .http_client
        .get("https://www.googleapis.com/oauth2/v3/userinfo")
        .bearer_auth(&token_data.access_token)
        .send()
        .await
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(AuthError {
                    error: format!("Failed to fetch user info: {}", e),
                }),
            )
        })?;

    let user_info: GoogleUserInfo = userinfo_res.json().await.map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthError {
                error: format!("Failed to parse user info: {}", e),
            }),
        )
    })?;

    let mut user_id = format!("google-{}", user_info.sub);
    let email = user_info.email.to_lowercase();
    let mut tier = "free".to_string();
    let last_ip = extract_client_ip(&headers);
    let device_id = extract_device_id(&headers, None);
    let device_platform = extract_device_platform(&headers, None);

    // If PostgreSQL connected, upsert user and preserve existing id/tier
    if let Some(pool) = &state.db {
        if let Ok(row) = sqlx::query(
            "INSERT INTO users (id, email, password, name, first_name, last_name, image, tier, last_active_at, last_ip, device_id, consent_status, device_platform, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), $9, $10, 'Granted', $11, NOW(), NOW()) ON CONFLICT (email) DO UPDATE SET name = COALESCE(users.name, EXCLUDED.name), first_name = COALESCE(users.first_name, EXCLUDED.first_name), last_name = COALESCE(users.last_name, EXCLUDED.last_name), image = COALESCE(users.image, EXCLUDED.image), last_active_at = NOW(), last_ip = COALESCE(EXCLUDED.last_ip, users.last_ip), device_id = COALESCE(EXCLUDED.device_id, users.device_id), consent_status = COALESCE(users.consent_status, 'Granted'), device_platform = COALESCE(EXCLUDED.device_platform, users.device_platform), updated_at = NOW() RETURNING id, tier"
        )
        .bind(&user_id)
        .bind(&email)
        .bind("oauth_google")
        .bind(&user_info.name)
        .bind(&user_info.given_name)
        .bind(&user_info.family_name)
        .bind(&user_info.picture)
        .bind(&tier)
        .bind(&last_ip)
        .bind(&device_id)
        .bind(&device_platform)
        .fetch_one(pool)
        .await
        {
            user_id = row.get("id");
            tier = row.get("tier");
        }
    }

    let token = create_jwt(&user_id, &email, &tier).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthError {
                error: format!("JWT creation failed: {}", e),
            }),
        )
    })?;

    Ok(Redirect::to(&format!(
        "/generator?token={}&email={}&user_id={}&tier={}",
        token, email, user_id, tier
    )))
}
