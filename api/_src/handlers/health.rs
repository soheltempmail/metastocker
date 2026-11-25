use axum::{
    extract::State,
    routing::get,
    Json, Router,
};
use serde::Serialize;

use crate::state::AppState;

#[derive(Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub engine: &'static str,
    pub framework: &'static str,
    pub version: &'static str,
    pub database: String,
}

pub async fn health_check(State(state): State<AppState>) -> Json<HealthResponse> {
    let db_status = match &state.db {
        Some(pool) => match sqlx::query("SELECT 1").execute(pool).await {
            Ok(_) => "connected".to_string(),
            Err(e) => format!("unhealthy: {}", e),
        },
        None => "offline-fallback".to_string(),
    };

    Json(HealthResponse {
        status: "ok",
        engine: "rust",
        framework: "axum",
        version: "0.1.0",
        database: db_status,
    })
}

pub fn router() -> Router<AppState> {
    Router::new().route("/health", get(health_check))
}
