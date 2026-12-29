// Auth API routes. Register, login, logout, current user, and Google callback.
use crate::auth::{
    clear_session_cookies, extract_client_ip, extract_device_id, extract_device_platform,
    get_claims, is_https_request, read_cookie, session_cookies, split_name, to_ms,
    ServerSessionPayload, SessionUser,
};
use crate::jwt::create_auth_token;
use crate::rate_limit;
use crate::response::{
    body_json, error, header_value, json, method_not_allowed, redirect, with_header,
    with_set_cookies, Resp,
};
use crate::supabase;
use crate::util::{body_str, encode_uri_component, field, js_str, nullable_str, truthy};
use axum::body::Bytes;
use axum::extract::Query;
use axum::http::{HeaderMap, Method};
use serde_json::{Value, json as j};
use std::collections::HashMap;

// 429 response with a retry-after value.
fn rate_limit_error(retry_after: u64) -> Resp {
    with_header(
        error(429, "Too many requests. Please try again later."),
        "retry-after",
        &retry_after.to_string(),
    )
}

// POST /api/auth/register: create a user and start a session.
pub async fn register(method: Method, headers: HeaderMap, body: Bytes) -> Resp {
    if method != Method::POST {
        return method_not_allowed("POST");
    }

    let ip = extract_client_ip(&headers).unwrap_or_else(|| "unknown".to_string());
    if let Err(retry) = rate_limit::check(
        &format!("register:{ip}"),
        10,
        std::time::Duration::from_secs(3600),
    ) {
        return rate_limit_error(retry);
    }

    let body = body_json(&body);
    let email = body_str(&body, "email").trim().to_lowercase();

    if email.is_empty() || !email.contains('@') {
        return error(400, "Valid email is required");
    }
    let password = body_str(&body, "password");
    if password.is_empty() || password.chars().count() < 6 {
        return error(400, "Password must be at least 6 characters");
    }

    let cleaned_name = body
        .get("name")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let (derived_first, derived_last) = split_name(cleaned_name.as_deref());
    let first_name = body
        .get("first_name")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or(derived_first);
    let last_name = body
        .get("last_name")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .or(derived_last);
    let phone = body
        .get("phone")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let tier = "free";
    let user_id = uuid::Uuid::new_v4().to_string();

    let password_hash = match bcrypt::hash(&password, 10) {
        Ok(hash) => hash,
        Err(e) => return error(500, &format!("Failed to hash password: {e}")),
    };

    if supabase::is_configured() {
        let lookup_query = format!(
            "select=id&email=eq.{}&limit=1",
            supabase::encode(&email)
        );
        match supabase::get_one("users", &lookup_query).await {
            Err(message) => return error(500, &format!("Database error: {message}")),
            Ok(Some(_)) => return error(409, "User with this email already exists"),
            Ok(None) => {}
        }

        let now = supabase::now_iso();
        let consent = body
            .get("consent_status")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Granted".to_string());
        let row = j!({
            "id": user_id,
            "email": email,
            "password": password_hash,
            "name": cleaned_name,
            "first_name": first_name,
            "last_name": last_name,
            "phone": phone,
            "tier": tier,
            "last_active_at": now,
            "last_ip": extract_client_ip(&headers),
            "device_id": extract_device_id(&headers, body.get("device_id")),
            "consent_status": consent,
            "device_platform": extract_device_platform(&headers, body.get("device_platform")),
            "created_at": now,
            "updated_at": now,
        });

        if let Err(err) = supabase::insert("users", row, false).await {
            if err.code.as_deref() == Some("23505") {
                return error(409, "User with this email already exists");
            }
            return error(500, &format!("Failed to create user: {}", err.message));
        }
    }

    let token = match create_auth_token(&user_id, &email, tier) {
        Ok(token) => token,
        Err(message) => return error(500, &message),
    };

    let cookies = session_cookies(
        &headers,
        &ServerSessionPayload {
            token: token.clone(),
            user: SessionUser {
                id: user_id.clone(),
                email: email.clone(),
                tier: tier.to_string(),
                last_name: last_name.clone(),
                image: None,
            },
        },
    );

    with_set_cookies(
        json(
            200,
            &j!({
                "token": token,
                "user_id": user_id,
                "email": email,
                "tier": tier,
                "last_name": last_name,
            }),
        ),
        cookies,
    )
}

// POST /api/auth/login: check the password and start a session.
pub async fn login(method: Method, headers: HeaderMap, body: Bytes) -> Resp {
    if method != Method::POST {
        return method_not_allowed("POST");
    }

    let ip = extract_client_ip(&headers).unwrap_or_else(|| "unknown".to_string());
    if let Err(retry) = rate_limit::check(
        &format!("login:{ip}"),
        30,
        std::time::Duration::from_secs(300),
    ) {
        return rate_limit_error(retry);
    }

    let body = body_json(&body);
    let email = body_str(&body, "email").trim().to_lowercase();

    if email.is_empty() {
        return error(400, "Email is required");
    }

    if supabase::is_configured() {
        let query = format!(
            "select=id,email,password,tier,name,last_name,image,is_blocked,block_reason,blocked_until&email=eq.{}&limit=1",
            supabase::encode(&email)
        );
        let row = match supabase::get_one("users", &query).await {
            Ok(row) => row,
            Err(message) => return error(500, &format!("Database query error: {message}")),
        };

        let Some(user) = row else {
            return error(401, "Invalid email or password");
        };

        let stored_password = js_str(field(&user, "password"));
        if stored_password == "oauth_google" {
            return error(
                401,
                "This account uses Google Sign-In. Please click 'Continue with Google'.",
            );
        }

        let attempted = body_str(&body, "password");
        let matches = !stored_password.is_empty()
            && bcrypt::verify(&attempted, &stored_password).unwrap_or(false);
        if !matches {
            return error(401, "Invalid email or password");
        }

        let blocked_until = to_ms(field(&user, "blocked_until"));
        let now_ms = chrono::Utc::now().timestamp_millis();
        let is_blocked = truthy(field(&user, "is_blocked"))
            && (blocked_until.is_none() || blocked_until.unwrap_or(0) > now_ms);
        if is_blocked {
            let reason = nullable_str(field(&user, "block_reason"))
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Your account has been suspended.".to_string());
            return error(403, &reason);
        }

        let user_id = js_str(field(&user, "id"));
        let consent = body
            .get("consent_status")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let patch = j!({
            "last_active_at": supabase::now_iso(),
            "last_ip": extract_client_ip(&headers),
            "device_id": extract_device_id(&headers, body.get("device_id")),
            "device_platform": extract_device_platform(&headers, body.get("device_platform")),
            "consent_status": consent,
            "updated_at": supabase::now_iso(),
        });
        let update_query = format!("id=eq.{}", supabase::encode(&user_id));
        let _ = supabase::update("users", &update_query, patch).await;

        let resolved_email = {
            let stored = js_str(field(&user, "email"));
            if stored.is_empty() { email } else { stored }
        };
        let tier = {
            let stored = js_str(field(&user, "tier"));
            if stored.is_empty() { "free".to_string() } else { stored }
        };
        let last_name = nullable_str(field(&user, "last_name"))
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .or_else(|| {
                let name = nullable_str(field(&user, "name"));
                split_name(name.as_deref()).1
            });
        let image = nullable_str(field(&user, "image"));
        let token = match create_auth_token(&user_id, &resolved_email, &tier) {
            Ok(token) => token,
            Err(message) => return error(500, &message),
        };

        let cookies = session_cookies(
            &headers,
            &ServerSessionPayload {
                token: token.clone(),
                user: SessionUser {
                    id: user_id.clone(),
                    email: resolved_email.clone(),
                    tier: tier.clone(),
                    last_name: last_name.clone(),
                    image: image.clone(),
                },
            },
        );

        return with_set_cookies(
            json(
                200,
                &j!({
                    "token": token,
                    "user_id": user_id,
                    "email": resolved_email,
                    "tier": tier,
                    "last_name": last_name,
                    "image": image,
                }),
            ),
            cookies,
        );
    }

    // Offline fallback (no database configured): keep local development usable.
    let user_id = "offline-user-id";
    let tier = "free";
    let token = match create_auth_token(user_id, &email, tier) {
        Ok(token) => token,
        Err(message) => return error(500, &message),
    };
    let cookies = session_cookies(
        &headers,
        &ServerSessionPayload {
            token: token.clone(),
            user: SessionUser {
                id: user_id.to_string(),
                email: email.clone(),
                tier: tier.to_string(),
                last_name: None,
                image: None,
            },
        },
    );
    with_set_cookies(
        json(
            200,
            &j!({
                "token": token,
                "user_id": user_id,
                "email": email,
                "tier": tier,
            }),
        ),
        cookies,
    )
}

// POST /api/auth/logout: clear the session cookies.
pub async fn logout(method: Method, headers: HeaderMap) -> Resp {
    if method != Method::POST {
        return method_not_allowed("POST");
    }
    let cookies = clear_session_cookies(&headers);
    with_set_cookies(json(200, &j!({ "ok": true })), cookies)
}

// GET /api/auth/me: return the signed-in user from the token.
pub async fn me(method: Method, headers: HeaderMap) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }

    let Some(claims) = get_claims(&headers) else {
        return error(401, "Missing or invalid Authorization header");
    };

    if supabase::is_configured() {
        let query = format!(
            "select=email,tier,name,last_name,image&id=eq.{}&limit=1",
            supabase::encode(&claims.sub)
        );
        if let Ok(Some(row)) = supabase::get_one("users", &query).await {
            let last_name = nullable_str(field(&row, "last_name"))
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .or_else(|| {
                    let name = nullable_str(field(&row, "name"));
                    split_name(name.as_deref()).1
                });
            let email = {
                let stored = js_str(field(&row, "email"));
                if stored.is_empty() { claims.email.clone() } else { stored }
            };
            let tier = {
                let stored = js_str(field(&row, "tier"));
                if stored.is_empty() { claims.tier.clone() } else { stored }
            };
            return json(
                200,
                &j!({
                    "sub": claims.sub,
                    "email": email,
                    "tier": tier,
                    "last_name": last_name,
                    "image": nullable_str(field(&row, "image")),
                    "exp": claims.exp,
                }),
            );
        }
    }

    json(
        200,
        &serde_json::to_value(&claims).unwrap_or_else(|_| j!({})),
    )
}

const OAUTH_STATE_COOKIE: &str = "taggen_oauth_state";

// Cookie helpers for Google OAuth.
fn clear_state_cookie(headers: &HeaderMap) -> String {
    let secure = if is_https_request(headers) { "; Secure" } else { "" };
    format!("{OAUTH_STATE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax{secure}")
}

/// Builds the Google redirect URI from configuration. Request Host headers are
/// never trusted outside localhost, to prevent redirect-URI host poisoning.
fn resolve_redirect_uri(headers: &HeaderMap) -> Result<String, String> {
    for name in ["PUBLIC_SITE_URL", "APP_URL", "NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_APP_URL"] {
        if let Ok(site) = std::env::var(name) {
            let site = site.trim().trim_end_matches('/');
            if !site.is_empty() {
                return Ok(format!("{site}/api/auth/callback/google"));
            }
        }
    }

    let forwarded_host = header_value(headers, "x-forwarded-host");
    let raw_host = forwarded_host
        .filter(|h| !h.is_empty())
        .or_else(|| header_value(headers, "host").filter(|h| !h.is_empty()))
        .unwrap_or_default();
    let is_local = raw_host.starts_with("localhost:") || raw_host.starts_with("127.0.0.1:");
    if is_local {
        let host = if raw_host.starts_with("127.0.0.1:") {
            "localhost:3000".to_string()
        } else {
            raw_host
        };
        return Ok(format!("http://{host}/api/auth/callback/google"));
    }

    Err("PUBLIC_SITE_URL is not configured".to_string())
}

// Trimmed non-empty string, or None.
fn nonempty_str(value: &Value) -> Option<String> {
    value
        .as_str()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

// GET /api/auth/callback/google: finish Google sign-in.
pub async fn google_callback(
    method: Method,
    headers: HeaderMap,
    Query(query): Query<HashMap<String, String>>,
) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }

    let state_clear = clear_state_cookie(&headers);
    let resp = match google_callback_inner(headers, query).await {
        Ok(resp) => resp,
        Err(message) => {
            let location = format!("/login?error={}", encode_uri_component(&message));
            redirect(&location)
        }
    };
    with_set_cookies(resp, vec![state_clear])
}

// Real Google callback: check state, swap code, find or create the user.
async fn google_callback_inner(
    headers: HeaderMap,
    query: HashMap<String, String>,
) -> Result<Resp, String> {
    // Verify OAuth state: cookie set by the frontend must match the returned state.
    let state_cookie = read_cookie(&headers, OAUTH_STATE_COOKIE);
    let state_query = query
        .get("state")
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let state_ok = match (&state_cookie, &state_query) {
        (Some(cookie), Some(returned)) => !cookie.is_empty() && cookie == returned,
        _ => false,
    };
    if !state_ok {
        let location = format!(
            "/login?error={}",
            encode_uri_component("Invalid OAuth state. Please try again.")
        );
        return Ok(redirect(&location));
    }

    if let Some(error_param) = query.get("error").filter(|s| !s.is_empty()) {
        let location = format!("/login?error={}", encode_uri_component(error_param));
        return Ok(redirect(&location));
    }

    let code = query
        .get("code")
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let Some(code) = code else {
        return Ok(error(400, "Missing authorization code from Google"));
    };

    let client_id = std::env::var("GOOGLE_CLIENT_ID")
        .ok()
        .filter(|s| !s.is_empty())
        .or_else(|| {
            std::env::var("NEXT_PUBLIC_GOOGLE_CLIENT_ID")
                .ok()
                .filter(|s| !s.is_empty())
        });
    let client_secret = std::env::var("GOOGLE_CLIENT_SECRET")
        .ok()
        .filter(|s| !s.is_empty());

    let (Some(client_id), Some(client_secret)) = (client_id, client_secret) else {
        let location = format!(
            "/login?error={}",
            encode_uri_component("Google Sign-In is not configured on the server")
        );
        return Ok(redirect(&location));
    };

    let redirect_uri = match resolve_redirect_uri(&headers) {
        Ok(uri) => uri,
        Err(message) => {
            let location = format!("/login?error={}", encode_uri_component(&message));
            return Ok(redirect(&location));
        }
    };

    let token_res = supabase::http()
        .post("https://oauth2.googleapis.com/token")
        .header("Content-Type", "application/x-www-form-urlencoded")
        .form(&[
            ("code", code.as_str()),
            ("client_id", client_id.as_str()),
            ("client_secret", client_secret.as_str()),
            ("redirect_uri", redirect_uri.as_str()),
            ("grant_type", "authorization_code"),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !token_res.status().is_success() {
        let err_text = token_res.text().await.unwrap_or_default();
        let location = format!(
            "/login?error={}",
            encode_uri_component(&format!("Google token error: {err_text}"))
        );
        return Ok(redirect(&location));
    }

    let token_data: Value = token_res.json().await.map_err(|e| e.to_string())?;
    let access_token = token_data
        .get("access_token")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());
    let Some(access_token) = access_token else {
        let location = format!(
            "/login?error={}",
            encode_uri_component("Google did not return an access token")
        );
        return Ok(redirect(&location));
    };

    let user_info_res = supabase::http()
        .get("https://www.googleapis.com/oauth2/v3/userinfo")
        .header("Authorization", format!("Bearer {access_token}"))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !user_info_res.status().is_success() {
        let location = format!(
            "/login?error={}",
            encode_uri_component("Failed to fetch Google profile")
        );
        return Ok(redirect(&location));
    }

    let user_info: Value = user_info_res.json().await.map_err(|e| e.to_string())?;
    let email_verified = user_info
        .get("email_verified")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    if !email_verified {
        let location = format!(
            "/login?error={}",
            encode_uri_component("Google email is not verified")
        );
        return Ok(redirect(&location));
    }

    let email = user_info
        .get("email")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_lowercase();
    if email.is_empty() {
        let location = format!(
            "/login?error={}",
            encode_uri_component("No email address was returned by Google")
        );
        return Ok(redirect(&location));
    }

    let info_name = nonempty_str(field(&user_info, "name"));
    let info_given = nonempty_str(field(&user_info, "given_name"));
    let info_family = nonempty_str(field(&user_info, "family_name"));
    let info_picture = nonempty_str(field(&user_info, "picture"));

    let mut user_id = format!(
        "google-{}",
        user_info
            .get("sub")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string())
            .unwrap_or_else(|| chrono::Utc::now().timestamp_millis().to_string())
    );
    let mut tier = "free".to_string();
    let mut last_name = info_family
        .clone()
        .or_else(|| split_name(info_name.as_deref()).1)
        .unwrap_or_default();
    let mut image = info_picture.clone().unwrap_or_default();

    if supabase::is_configured() {
        let lookup = format!(
            "select=id,name,first_name,last_name,image,tier&email=eq.{}&limit=1",
            supabase::encode(&email)
        );
        let existing = supabase::get_one("users", &lookup).await.ok().flatten();

        let ip = extract_client_ip(&headers);
        let device_id = extract_device_id(&headers, None);
        let device_platform = extract_device_platform(&headers, None);

        if let Some(row) = existing {
            user_id = js_str(field(&row, "id"));
            tier = {
                let stored = js_str(field(&row, "tier"));
                if stored.is_empty() { "free".to_string() } else { stored }
            };
            let row_last_name = nullable_str(field(&row, "last_name"))
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let row_name = nullable_str(field(&row, "name"));
            last_name = row_last_name
                .clone()
                .or_else(|| split_name(row_name.as_deref()).1)
                .unwrap_or(last_name.clone());
            let row_image = nullable_str(field(&row, "image"))
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            image = row_image.clone().unwrap_or(image.clone());

            let now = supabase::now_iso();
            let mut patch = serde_json::Map::new();
            patch.insert("last_active_at".into(), Value::String(now.clone()));
            patch.insert("updated_at".into(), Value::String(now));
            if let Some(ip) = ip {
                patch.insert("last_ip".into(), Value::String(ip));
            }
            if let Some(device_id) = device_id {
                patch.insert("device_id".into(), Value::String(device_id));
            }
            if !device_platform.is_empty() {
                patch.insert("device_platform".into(), Value::String(device_platform));
            }
            if row_name.is_none() {
                if let Some(name) = info_name.clone() {
                    patch.insert("name".into(), Value::String(name));
                }
            }
            let row_first_open = nullable_str(field(&row, "first_name")).is_none();
            if row_first_open {
                if let Some(given) = info_given.clone() {
                    patch.insert("first_name".into(), Value::String(given));
                }
            }
            if row_last_name.is_none() {
                if let Some(family) = info_family.clone() {
                    patch.insert("last_name".into(), Value::String(family));
                }
            }
            if row_image.is_none() {
                if let Some(picture) = info_picture.clone() {
                    patch.insert("image".into(), Value::String(picture));
                }
            }

            let update_query = format!("id=eq.{}", supabase::encode(&user_id));
            let _ = supabase::update("users", &update_query, Value::Object(patch)).await;
        } else {
            let now = supabase::now_iso();
            let row = j!({
                "id": user_id,
                "email": email,
                "password": "oauth_google",
                "name": info_name.clone(),
                "first_name": info_given.clone(),
                "last_name": info_family.clone(),
                "image": info_picture.clone(),
                "tier": tier,
                "last_active_at": now,
                "last_ip": ip,
                "device_id": device_id,
                "device_platform": device_platform,
                "consent_status": "Granted",
                "created_at": now,
                "updated_at": now,
            });

            if let Err(insert_error) = supabase::insert("users", row, false).await {
                let _ = insert_error;
                // A concurrent sign-in may have created the row; fall back to it.
                let raced = format!(
                    "select=id,tier&email=eq.{}&limit=1",
                    supabase::encode(&email)
                );
                if let Ok(Some(raced_row)) = supabase::get_one("users", &raced).await {
                    user_id = js_str(field(&raced_row, "id"));
                    let stored = js_str(field(&raced_row, "tier"));
                    tier = if stored.is_empty() {
                        "free".to_string()
                    } else {
                        stored
                    };
                }
            }
        }
    }

    let token = create_auth_token(&user_id, &email, &tier)?;

    let cookies = session_cookies(
        &headers,
        &ServerSessionPayload {
            token: token.clone(),
            user: SessionUser {
                id: user_id.clone(),
                email: email.clone(),
                tier: tier.clone(),
                last_name: if last_name.is_empty() {
                    None
                } else {
                    Some(last_name.clone())
                },
                image: if image.is_empty() {
                    None
                } else {
                    Some(image.clone())
                },
            },
        },
    );

    let wants_json = header_value(&headers, "accept")
        .map(|v| v.contains("application/json"))
        .unwrap_or(false);

    if wants_json {
        return Ok(with_set_cookies(
            json(
                200,
                &j!({
                    "token": token,
                    "email": email,
                    "user_id": user_id,
                    "tier": tier,
                    "last_name": if last_name.is_empty() { Value::Null } else { Value::String(last_name) },
                    "image": if image.is_empty() { Value::Null } else { Value::String(image) },
                }),
            ),
            cookies,
        ));
    }

    // Never put the session token in the URL. Cookies carry the session;
    // the frontend reads the session cookie or calls /api/auth/me.
    Ok(with_set_cookies(redirect("/generator"), cookies))
}
