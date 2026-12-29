// Daily token quota. Reads, signs, and verifies the quota JWT cookie.
use crate::auth::read_cookie;
use crate::jwt::{now_secs, sign_jwt, verify_jwt};
use crate::response::header_value;
use crate::util::field;
use axum::http::HeaderMap;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

pub const TOKEN_QUOTA_COOKIE: &str = "taggen_token_jwt";
const COOKIE_MAX_AGE: i64 = 60 * 60 * 24 * 7;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TokenQuotaClaims {
    pub sub: String,
    pub tier: String,
    pub date: String,
    pub limit: i64,
    pub used: i64,
    pub typ: String,
    pub exp: i64,
}

// Date helper for the daily quota window.
pub fn today_utc() -> String {
    chrono::Utc::now().format("%Y-%m-%d").to_string()
}

// Read the quota token from the body, a header, or a cookie.
pub fn read_quota_jwt(headers: &HeaderMap, body_jwt: Option<&Value>) -> Option<String> {
    if let Some(token) = body_jwt.and_then(|v| v.as_str()) {
        let token = token.trim();
        if !token.is_empty() {
            return Some(token.to_string());
        }
    }
    if let Some(header) = header_value(headers, "x-token-quota") {
        let header = header.trim();
        if !header.is_empty() {
            return Some(header.to_string());
        }
    }
    read_cookie(headers, TOKEN_QUOTA_COOKIE)
}

// Only quota tokens are accepted here.
pub fn verify_quota_jwt(token: Option<&str>) -> Option<TokenQuotaClaims> {
    let token = token?;
    let claims = verify_jwt::<TokenQuotaClaims>(token)?;
    if claims.typ == "quota" {
        Some(claims)
    } else {
        None
    }
}

// Build new claims for today.
pub fn create_quota_claims(sub: &str, tier: &str, daily_limit: i64) -> TokenQuotaClaims {
    TokenQuotaClaims {
        sub: sub.to_string(),
        tier: tier.to_string(),
        date: today_utc(),
        limit: daily_limit,
        used: 0,
        typ: "quota".to_string(),
        exp: now_secs() + 60 * 60 * 24 * 2,
    }
}

// Response body returned to the client.
pub fn build_quota_response(claims: &TokenQuotaClaims, token_jwt: &str) -> Value {
    let is_unlimited = claims.limit < 0;
    let remaining = if is_unlimited {
        -1
    } else {
        (claims.limit - claims.used).max(0)
    };
    json!({
        "token_jwt": token_jwt,
        "allowed": is_unlimited || remaining > 0,
        "tier": claims.tier,
        "daily_limit": claims.limit,
        "used": claims.used,
        "remaining": remaining,
        "is_unlimited": is_unlimited,
        "date": claims.date,
    })
}

// Sign the claims and build the cookie value.
pub fn sign_quota(claims: &TokenQuotaClaims) -> Result<String, String> {
    let value = serde_json::to_value(claims).map_err(|e| e.to_string())?;
    sign_jwt(&value)
}

pub fn quota_cookie(token_jwt: &str) -> String {
    format!("{TOKEN_QUOTA_COOKIE}={token_jwt}; Path=/; Max-Age={COOKIE_MAX_AGE}; SameSite=Lax")
}

#[allow(dead_code)]
pub fn claims_field<'a>(claims: &'a Value, key: &str) -> &'a Value {
    field(claims, key)
}
