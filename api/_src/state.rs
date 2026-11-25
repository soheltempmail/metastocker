use sqlx::PgPool;
use std::sync::Arc;
use tokio::sync::RwLock;
use crate::ai::KeyRotationPool;

/// Shared application state passed to Axum route handlers.
#[derive(Clone)]
pub struct AppState {
    pub db: Option<PgPool>,
    pub key_pool: Arc<RwLock<KeyRotationPool>>,
    pub http_client: reqwest::Client,
}

impl AppState {
    pub fn new(db: Option<PgPool>) -> Self {
        Self {
            db,
            key_pool: Arc::new(RwLock::new(KeyRotationPool::new())),
            http_client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(30))
                .build()
                .unwrap_or_default(),
        }
    }
}
