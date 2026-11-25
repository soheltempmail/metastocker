use sqlx::postgres::{PgPool, PgPoolOptions};
use sqlx::Executor;
use std::env;
use std::time::Duration;

const INIT_SQL: &str = include_str!("../migrations/001_init.sql");

/// Initialize the PostgreSQL connection pool using `DATABASE_URL` from the environment.
/// If `DATABASE_URL` is not set or the database is currently unreachable, returns `None`
/// and allows the application to proceed gracefully with offline fallbacks.
pub async fn init_pool() -> Option<PgPool> {
    let database_url = env::var("DATABASE_URL").ok()?;
    let trimmed = database_url.trim();
    if trimmed.is_empty() {
        return None;
    }

    match PgPoolOptions::new()
        .max_connections(5)
        .acquire_timeout(Duration::from_secs(8))
        .connect(trimmed)
        .await
    {
        Ok(pool) => {
            tracing::info!("Connected to PostgreSQL database successfully.");
            // Automatically ensure tables and default limits exist
            if let Err(err) = pool.execute(INIT_SQL).await {
                tracing::warn!("Auto-migration notice: {}", err);
            } else {
                tracing::info!("Database schema verified and ready.");
            }
            Some(pool)
        }
        Err(err) => {
            tracing::warn!("Could not connect to PostgreSQL: {}. Running in offline fallback mode.", err);
            None
        }
    }
}
