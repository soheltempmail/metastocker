// Health route. Reports that the API and Supabase config respond.
use crate::response::{Resp, json, method_not_allowed};
use crate::supabase;
use axum::http::Method;
use serde_json::json;

pub async fn handler(method: Method) -> Resp {
    if method != Method::GET {
        return method_not_allowed("GET");
    }

    // Check Supabase with a tiny query; report offline when not configured.
    let database = if supabase::is_configured() {
        match supabase::count("users", "select=id&limit=1").await {
            Ok(_) => "connected".to_string(),
            Err(message) => format!("unhealthy: {message}"),
        }
    } else {
        "offline-fallback".to_string()
    };

    json(
        200,
        &json!({
            "status": "ok",
            "engine": "rust",
            "framework": "axum",
            "version": "0.1.0",
            "database": database,
        }),
    )
}
