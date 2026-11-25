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

const DEFAULT_JWT_SECRET: &str = "taggen-jwt-secret-replace-in-production";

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
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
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

fn get_jwt_secret() -> String {
    env::var("JWT_SECRET")
        .or_else(|_| env::var("AUTH_SECRET"))
        .or_else(|_| env::var("NEXTAUTH_SECRET"))
        .unwrap_or_else(|_| DEFAULT_JWT_SECRET.to_string())
}

fn create_jwt(user_id: &str, email: &str, tier: &str) -> Result<String, String> {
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
            "INSERT INTO users (id, email, password, name, tier, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())"
        )
        .bind(&user_id)
        .bind(&email)
        .bind(&password_hash)
        .bind(&body.name)
        .bind(&tier)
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
        let user = sqlx::query("SELECT id, email, password, tier FROM users WHERE email = $1 LIMIT 1")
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

                let user_id: String = row.get("id");
                let user_email: Option<String> = row.get("email");
                let tier: String = row.get("tier");
                let resolved_email = user_email.unwrap_or(email);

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

    let host = headers
        .get("x-forwarded-host")
        .or_else(|| headers.get("host"))
        .and_then(|h| h.to_str().ok())
        .unwrap_or("localhost:3000");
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

    let user_id = format!("google-{}", user_info.sub);
    let email = user_info.email.to_lowercase();
    let tier = "free".to_string();

    // If PostgreSQL connected, upsert user
    if let Some(pool) = &state.db {
        let _ = sqlx::query(
            "INSERT INTO users (id, email, password, tier, created_at, updated_at) VALUES ($1, $2, $3, $4, NOW(), NOW()) ON CONFLICT (email) DO UPDATE SET updated_at = NOW()"
        )
        .bind(&user_id)
        .bind(&email)
        .bind("oauth_google")
        .bind(&tier)
        .execute(pool)
        .await;
    }

    let token = create_jwt(&user_id, &email, &tier).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(AuthError {
                error: format!("JWT creation failed: {}", e),
            }),
        )
    })?;

    Ok(Redirect::to(&format!("/generator?token={}&email={}&user_id={}", token, email, user_id)))
}
