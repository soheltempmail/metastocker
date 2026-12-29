// JWT helpers. Signs and verifies HS256 tokens for users, admins, and quota cookies.
use jsonwebtoken::{Algorithm, DecodingKey, EncodingKey, Header, Validation, decode, encode};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthClaims {
    pub sub: String,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub tier: String,
    /// Token type marker: "auth" for session tokens. Rejects quota tokens.
    #[serde(default)]
    pub typ: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub exp: Option<i64>,
}

/// Secret resolution order: JWT_SECRET, then AUTH_SECRET, then NEXTAUTH_SECRET.
/// Fails closed when none is set — there is no hard-coded fallback secret.
pub fn jwt_secret() -> Result<String, String> {
    for name in ["JWT_SECRET", "AUTH_SECRET", "NEXTAUTH_SECRET"] {
        if let Ok(secret) = std::env::var(name) {
            if !secret.is_empty() {
                return Ok(secret);
            }
        }
    }
    Err("JWT_SECRET is not configured".to_string())
}

// Sign a claims object with the secret.
pub fn sign_jwt(claims: &Value) -> Result<String, String> {
    let secret = jwt_secret()?;
    encode(
        &Header::new(Algorithm::HS256),
        claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| e.to_string())
}

// Verify the signature, algorithm, and expiry.
pub fn verify_jwt<T: DeserializeOwned>(token: &str) -> Option<T> {
    let secret = jwt_secret().ok()?;
    let mut validation = Validation::new(Algorithm::HS256);
    validation.leeway = 0;
    validation.validate_exp = true;
    // `exp` stays a required claim (default for Validation::new).
    decode::<T>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &validation,
    )
    .ok()
    .map(|data| data.claims)
}

/// Verifies a session token. Quota tokens (typ = "quota") are rejected.
pub fn verify_auth_jwt(token: &str) -> Option<AuthClaims> {
    let claims = verify_jwt::<AuthClaims>(token)?;
    if claims.typ == "auth" {
        Some(claims)
    } else {
        None
    }
}

// Current UTC time in seconds.
pub fn now_secs() -> i64 {
    chrono::Utc::now().timestamp()
}

/// Creates the 30-day session token stored in cookie & localStorage after login/registration.
pub fn create_auth_token(user_id: &str, email: &str, tier: &str) -> Result<String, String> {
    sign_jwt(&json!({
        "sub": user_id,
        "email": email,
        "tier": tier,
        "typ": "auth",
        "exp": now_secs() + 60 * 60 * 24 * 30,
    }))
}
