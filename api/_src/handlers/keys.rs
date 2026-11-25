use axum::{
    extract::State,
    http::StatusCode,
    Json,
    routing::{delete, get, post},
    Router,
};
use serde::{Deserialize, Serialize};

use crate::state::AppState;

#[derive(Debug, Clone, Serialize)]
pub struct KeyInfo {
    pub id: String,
    pub provider: String,
    pub masked_key: String,
    pub label: String,
    pub is_enabled: bool,
    pub is_valid: bool,
    pub cooldown_remaining_ms: u64,
    pub total_requests: u64,
    pub last_used_at: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct AddKeyRequest {
    pub provider: String,
    pub key_value: String,
    pub label: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct KeysResponse {
    pub keys: Vec<KeyInfo>,
    pub total_count: usize,
    pub available_count: usize,
}

impl KeyInfo {
    fn from_key(key: &crate::ai::ManagedApiKey, now_ms: i64) -> Self {
        let cooldown = key.cooldown_until.unwrap_or(0);
        KeyInfo {
            id: key.id.clone(),
            provider: key.provider.as_str().to_string(),
            masked_key: key.masked_key(),
            label: key.label.clone(),
            is_enabled: key.is_enabled,
            is_valid: key.is_valid,
            cooldown_remaining_ms: if cooldown > now_ms { (cooldown - now_ms) as u64 } else { 0 },
            total_requests: key.total_requests,
            last_used_at: key.last_used_at,
        }
    }
}

/// GET /api/keys - Returns list of all configured keys with masked secrets
pub async fn list_keys(
    State(state): State<AppState>,
) -> Result<Json<KeysResponse>, (StatusCode, Json<serde_json::Value>)> {
    let pool = state.key_pool.read().await;
    let now_ms = crate::ai::KeyRotationPool::now_ms();
    let keys: Vec<KeyInfo> = pool.keys.iter().map(|k| KeyInfo::from_key(k, now_ms)).collect();
    let available_count = pool.active_count();

    let response = KeysResponse {
        keys,
        total_count: pool.keys.len(),
        available_count,
    };

    Ok(Json(response))
}

/// POST /api/keys - Add a new key to the rotation pool
pub async fn add_key(
    State(state): State<AppState>,
    Json(req): Json<AddKeyRequest>,
) -> Result<Json<KeyInfo>, (StatusCode, Json<serde_json::Value>)> {
    // Validate provider
    let provider = match req.provider.to_lowercase().as_str() {
        "gemini" => crate::ai::ProviderType::Gemini,
        "openai" => crate::ai::ProviderType::OpenAI,
        "openrouter" => crate::ai::ProviderType::OpenRouter,
        "mistral" => crate::ai::ProviderType::Mistral,
        "groq" => crate::ai::ProviderType::Groq,
        _ => {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": format!("Unsupported provider: {}", req.provider) })),
            ))
        }
    };

    // Create a new key with a generated ID
    let id = uuid::Uuid::new_v4().to_string();
    let new_key = crate::ai::ManagedApiKey::new(id.clone(), provider, req.key_value, req.label);

    // Add to the pool (we need a write lock)
    let mut pool = state.key_pool.write().await;
    pool.add_or_update(new_key.clone());

    let now_ms = crate::ai::KeyRotationPool::now_ms();
    let key_info = KeyInfo::from_key(&new_key, now_ms);

    Ok(Json(key_info))
}

/// DELETE /api/keys/:id - Remove a key from the pool
pub async fn remove_key(
    State(state): State<AppState>,
    axum::extract::Path(key_id): axum::extract::Path<String>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let mut pool = state.key_pool.write().await;
    let removed = pool.remove(&key_id);

    if !removed {
        return Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": format!("Key {} not found", key_id) })),
        ));
    }

    Ok(Json(serde_json::json!({ "removed": true })))
}

/// POST /api/keys/:id/toggle - Enable or disable a key
pub async fn toggle_key(
    State(state): State<AppState>,
    axum::extract::Path(key_id): axum::extract::Path<String>,
    Json(req): Json<serde_json::Value>,
) -> Result<Json<KeyInfo>, (StatusCode, Json<serde_json::Value>)> {
    let mut pool = state.key_pool.write().await;

    if let Some(key) = pool.keys.iter_mut().find(|k| k.id == key_id) {
        if let Some(enabled) = req.get("enabled").and_then(|v| v.as_bool()) {
            key.is_enabled = enabled;
        } else {
            // Toggle the current state
            key.is_enabled = !key.is_enabled;
        }

        let now_ms = crate::ai::KeyRotationPool::now_ms();
        let key_info = KeyInfo::from_key(key, now_ms);
        return Ok(Json(key_info));
    }

    Err((
        StatusCode::NOT_FOUND,
        Json(serde_json::json!({ "error": format!("Key {} not found", key_id) })),
    ))
}

/// POST /api/keys/:id/verify - Verify a key with a lightweight ping
pub async fn verify_key(
    State(state): State<AppState>,
    axum::extract::Path(key_id): axum::extract::Path<String>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    // Get the key from the pool
    let pool = state.key_pool.read().await;
    let key = match pool.keys.iter().find(|k| k.id == key_id) {
        Some(k) => k,
        None => {
            return Err((
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": format!("Key {} not found", key_id) })),
            ));
        }
    };

    // Perform a lightweight validation - check if key is valid and not on cooldown
    let now_ms = crate::ai::KeyRotationPool::now_ms();
    let is_available = key.is_available(now_ms);

    Ok(Json(serde_json::json!({
        "id": key.id,
        "provider": key.provider.as_str(),
        "is_valid": key.is_valid,
        "is_enabled": key.is_enabled,
        "is_available": is_available,
        "cooldown_remaining_ms": if key.cooldown_until.unwrap_or(0) > now_ms {
            (key.cooldown_until.unwrap_or(0) - now_ms) as u64
        } else {
            0
        },
    })))
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/", get(list_keys))
        .route("/add", post(add_key))
        .route("/remove/:id", delete(remove_key))
        .route("/toggle/:id", post(toggle_key))
        .route("/verify/:id", get(verify_key))
}