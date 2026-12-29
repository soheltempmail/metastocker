// Router setup. Builds the Axum app and maps /api/* paths to handlers.
pub mod admin;
pub mod auth;
pub mod health;
pub mod user;

use axum::Router;
use axum::routing::any;

/// All API routes. Vercel rewrites every backend path to `/api/axum`,
/// and Axum matches the original request path.
pub fn app() -> Router {
    Router::new()
        .route("/api/health", any(health::handler))
        // Auth routes.
        .route("/api/auth/register", any(auth::register))
        .route("/api/auth/login", any(auth::login))
        .route("/api/auth/logout", any(auth::logout))
        .route("/api/auth/me", any(auth::me))
        .route("/api/auth/callback/google", any(auth::google_callback))
        // User routes.
        .route("/api/user/profile", any(user::profile))
        .route("/api/user/tier-limits", any(user::tier_limits))
        .route("/api/user/token-quota", any(user::token_quota))
        .route("/api/user/token-quota/consume", any(user::token_quota_consume))
        .route("/api/user/api-keys", any(user::api_keys))
        // Admin routes.
        .route("/api/admin/admins", any(admin::admins))
        .route("/api/admin/login", any(admin::login))
        .route("/api/admin/me", any(admin::me))
        .route("/api/admin/payments", any(admin::payments))
        .route("/api/admin/payments/status", any(admin::payment_status))
        .route("/api/admin/system-health", any(admin::system_health))
        .route("/api/admin/tier-limits", any(admin::tier_limits))
        .route("/api/admin/users", any(admin::users))
        .route("/api/admin/users/details", any(admin::user_details))
        .route("/api/admin/users/tier", any(admin::user_tier))
        .route("/api/admin/users/block", any(admin::user_block))
        .route("/api/admin/users/{user_id}", any(admin::delete_user))
        .route("/api/admin/users/{user_id}/profile", any(admin::user_profile))
}
