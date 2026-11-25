use sqlx::PgPool;
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use crate::ai::KeyRotationPool;

/// Cached tier limits per subscription tier (`free`, `pro`).
#[derive(Clone, Debug)]
pub struct CachedTierLimits {
    pub max_requests: i32,
    pub max_images_per_album: i32,
    pub max_albums: i32,
    pub daily_tokens: i32,
}

/// Shared application state passed to Axum route handlers.
#[derive(Clone)]
pub struct AppState {
    pub db: Option<PgPool>,
    pub key_pool: Arc<RwLock<KeyRotationPool>>,
    pub tier_limits_cache: Arc<RwLock<HashMap<String, CachedTierLimits>>>,
    pub http_client: reqwest::Client,
}

impl AppState {
    pub fn new(db: Option<PgPool>) -> Self {
        Self {
            db,
            key_pool: Arc::new(RwLock::new(KeyRotationPool::new())),
            tier_limits_cache: Arc::new(RwLock::new(HashMap::new())),
            http_client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(30))
                .build()
                .unwrap_or_default(),
        }
    }
}
