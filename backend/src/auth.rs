// Auth helpers. Reads sessions and cookies, checks JWTs, and sets or clears session cookies.
use crate::jwt::{AuthClaims, verify_auth_jwt};
use crate::response::header_value;
use crate::supabase;
use crate::util::{decode_uri_component, encode_uri_component, field, js_str, truthy};
use axum::http::HeaderMap;
use serde::Serialize;
use serde_json::Value;

const SESSION_COOKIE_NAME: &str = "taggen_session";
const AUTH_TOKEN_COOKIE_NAME: &str = "taggen_auth_token";
const SESSION_COOKIE_MAX_AGE: i64 = 60 * 60 * 24 * 30; // 30 days

#[derive(Debug, Clone, Serialize)]
pub struct SessionUser {
    pub id: String,
    pub email: String,
    pub tier: String,
    #[serde(rename = "lastName", skip_serializing_if = "Option::is_none")]
    pub last_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ServerSessionPayload {
    pub token: String,
    pub user: SessionUser,
}

// Token sources: Authorization header and cookies.
pub fn get_bearer_token(headers: &HeaderMap) -> Option<String> {
    let header = header_value(headers, "authorization")?;
    if !header.starts_with("Bearer ") {
        return None;
    }
    let token = header["Bearer ".len()..].trim();
    if token.is_empty() {
        None
    } else {
        Some(token.to_string())
    }
}

pub fn read_cookie(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = header_value(headers, "cookie")?;
    let prefix = format!("{name}=");
    for part in raw.split(';') {
        let trimmed = part.trim();
        if let Some(value) = trimmed.strip_prefix(&prefix) {
            if value.is_empty() {
                return None;
            }
            return Some(decode_uri_component(value).unwrap_or_else(|| value.to_string()));
        }
    }
    None
}

// Try the bearer header, then the auth cookie, then the session cookie.
pub fn get_claims(headers: &HeaderMap) -> Option<AuthClaims> {
    if let Some(bearer) = get_bearer_token(headers) {
        if let Some(claims) = verify_auth_jwt(&bearer) {
            return Some(claims);
        }
    }

    if let Some(token_cookie) = read_cookie(headers, AUTH_TOKEN_COOKIE_NAME) {
        if let Some(claims) = verify_auth_jwt(&token_cookie) {
            return Some(claims);
        }
    }

    if let Some(session_cookie) = read_cookie(headers, SESSION_COOKIE_NAME) {
        if let Ok(parsed) = serde_json::from_str::<Value>(&session_cookie) {
            if let Some(token) = parsed.get("token").and_then(|v| v.as_str()) {
                if !token.is_empty() {
                    return verify_auth_jwt(token);
                }
            }
        }
    }

    None
}

// Cookie helpers: secure flag and session cookie values.
fn is_production() -> bool {
    std::env::var("NODE_ENV").map(|v| v == "production").unwrap_or(false)
        || std::env::var("VERCEL_ENV").map(|v| v == "production").unwrap_or(false)
}

pub fn is_https_request(headers: &HeaderMap) -> bool {
    if let Some(proto) = header_value(headers, "x-forwarded-proto") {
        if let Some(first) = proto.split(',').next() {
            return first.trim() == "https";
        }
    }
    is_production()
}

pub fn session_cookies(headers: &HeaderMap, session: &ServerSessionPayload) -> Vec<String> {
    let secure = if is_https_request(headers) { "; Secure" } else { "" };
    let session_json = serde_json::to_string(session).unwrap_or_else(|_| "{}".to_string());
    let encoded_session = encode_uri_component(&session_json);
    let encoded_token = encode_uri_component(&session.token);
    vec![
        format!(
            "{SESSION_COOKIE_NAME}={encoded_session}; Path=/; Max-Age={SESSION_COOKIE_MAX_AGE}; SameSite=Lax{secure}"
        ),
        format!(
            "{AUTH_TOKEN_COOKIE_NAME}={encoded_token}; Path=/; Max-Age={SESSION_COOKIE_MAX_AGE}; SameSite=Lax; HttpOnly{secure}"
        ),
    ]
}

pub fn clear_session_cookies(headers: &HeaderMap) -> Vec<String> {
    let secure = if is_https_request(headers) { "; Secure" } else { "" };
    vec![
        format!("{SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax{secure}"),
        format!(
            "{AUTH_TOKEN_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly{secure}"
        ),
    ]
}

// Request details: client IP and device info.
pub fn extract_client_ip(headers: &HeaderMap) -> Option<String> {
    for name in [
        "cf-connecting-ip",
        "x-vercel-forwarded-for",
        "x-forwarded-for",
        "x-real-ip",
    ] {
        if let Some(value) = header_value(headers, name) {
            if let Some(first) = value.split(',').next() {
                let first = first.trim();
                if !first.is_empty() {
                    return Some(first.chars().take(128).collect());
                }
            }
        }
    }
    None
}

fn truncate(value: &str, max: usize) -> String {
    value.chars().take(max).collect()
}

pub fn extract_device_id(headers: &HeaderMap, body_device_id: Option<&Value>) -> Option<String> {
    if let Some(device) = body_device_id.and_then(|v| v.as_str()) {
        let device = device.trim();
        if !device.is_empty() {
            return Some(truncate(device, 128));
        }
    }
    if let Some(header) = header_value(headers, "x-device-id") {
        let header = header.trim();
        if !header.is_empty() {
            return Some(truncate(header, 128));
        }
    }
    read_cookie(headers, "taggen_device_id")
}

pub fn extract_device_platform(headers: &HeaderMap, body_platform: Option<&Value>) -> String {
    if let Some(platform) = body_platform.and_then(|v| v.as_str()) {
        let platform = platform.trim();
        if !platform.is_empty() {
            return truncate(platform, 128);
        }
    }
    if let Some(header) = header_value(headers, "x-device-platform") {
        let header = header.trim();
        if !header.is_empty() {
            return truncate(header, 128);
        }
    }
    if let Some(cookie) = read_cookie(headers, "taggen_device_platform") {
        if !cookie.is_empty() {
            return cookie;
        }
    }

    let ua = header_value(headers, "user-agent")
        .unwrap_or_default()
        .to_lowercase();
    if ua.is_empty() {
        return "Standard Web Client".to_string();
    }

    let os = if ua.contains("windows") {
        "Windows"
    } else if ua.contains("android") {
        "Android"
    } else if ua.contains("iphone") || ua.contains("ipad") {
        "iOS"
    } else if ua.contains("mac os") || ua.contains("macintosh") {
        "macOS"
    } else if ua.contains("linux") {
        "Linux"
    } else {
        return "Standard Web Client".to_string();
    };

    let browser = if ua.contains("edg/") {
        "Edge"
    } else if ua.contains("chrome/") {
        "Chrome"
    } else if ua.contains("firefox/") {
        "Firefox"
    } else if ua.contains("safari/") {
        "Safari"
    } else {
        "Web Client"
    };

    format!("{os} • {browser}")
}

// Admin check: token tier, env list, or the users.is_admin column.
fn configured_admin_emails() -> Vec<String> {
    std::env::var("ADMIN_EMAILS")
        .unwrap_or_default()
        .split(',')
        .map(|email| email.trim().to_lowercase())
        .filter(|email| !email.is_empty())
        .collect()
}

/// True when the JWT belongs to an admin (admin token, ADMIN_EMAILS, or users.is_admin).
pub async fn is_admin_claims(claims: &AuthClaims) -> bool {
    if claims.tier.eq_ignore_ascii_case("admin") {
        return true;
    }

    if configured_admin_emails()
        .iter()
        .any(|email| email == &claims.email.to_lowercase())
    {
        return true;
    }

    if !supabase::is_configured() {
        return false;
    }

    let query = format!("select=is_admin&id=eq.{}", supabase::encode(&claims.sub));
    match supabase::get_one("users", &query).await {
        Ok(Some(row)) => truthy(field(&row, "is_admin")),
        _ => false,
    }
}

// Guard for admin routes: 401 when signed out, 403 when not admin.
pub async fn require_admin(headers: &HeaderMap) -> Result<AuthClaims, (u16, String)> {
    let claims = get_claims(headers)
        .ok_or((401u16, "Admin authentication required".to_string()))?;
    if is_admin_claims(&claims).await {
        Ok(claims)
    } else {
        Err((403u16, "Admin privileges required".to_string()))
    }
}

// Value helpers: dates to milliseconds and splitting names.
pub fn to_ms(value: &Value) -> Option<i64> {
    match value {
        Value::Null => None,
        Value::Number(n) => {
            let ms = n
                .as_i64()
                .or_else(|| n.as_f64().map(|f| f as i64))
                .unwrap_or(0);
            if ms == 0 { None } else { Some(ms) }
        }
        Value::String(s) => {
            if s.is_empty() {
                return None;
            }
            if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(s) {
                return Some(dt.timestamp_millis());
            }
            for fmt in ["%Y-%m-%dT%H:%M:%S%.f", "%Y-%m-%d %H:%M:%S%.f"] {
                if let Ok(ndt) = chrono::NaiveDateTime::parse_from_str(s, fmt) {
                    return Some(ndt.and_utc().timestamp_millis());
                }
            }
            None
        }
        _ => None,
    }
}

pub fn split_name(full: Option<&str>) -> (Option<String>, Option<String>) {
    let raw = full.unwrap_or("").trim();
    if raw.is_empty() {
        return (None, None);
    }
    let mut parts = raw.split_whitespace();
    let first = parts.next().map(|s| s.to_string());
    let rest: Vec<&str> = parts.collect();
    let last = if rest.is_empty() {
        None
    } else {
        Some(rest.join(" "))
    };
    (first, last)
}

/// Used only where a string field may hold a non-string JSON value.
pub fn value_to_string(value: &Value) -> String {
    js_str(value)
}
