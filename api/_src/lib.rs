//! MetaStocker Native Rust Serverless Backend
//! High-performance Axum handlers, models, and PostgreSQL pooling.

pub mod ai;
pub mod db;
pub mod handlers;
pub mod models;
pub mod state;

pub use db::init_pool;
pub use handlers::{auth, generator, health, user, keys, admin};
pub use state::AppState;
