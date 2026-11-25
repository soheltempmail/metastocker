use axum::{
    body::Body,
    extract::Request as AxumRequest,
    middleware::{self, Next},
    response::Response as AxumResponse,
    routing::get,
    Router,
};
use http::{header, HeaderValue, Request as HttpRequest};
use std::env;
use tower::ServiceExt;
use vercel_runtime::{Error, Request, Response, ResponseBody, run, service_fn};
use metastocker_backend::{auth, db, generator, health, user, AppState};

async fn default_cache_control(req: AxumRequest, next: Next) -> AxumResponse {
    let mut res = next.run(req).await;
    if !res.headers().contains_key(header::CACHE_CONTROL) {
        res.headers_mut().insert(
            header::CACHE_CONTROL,
            HeaderValue::from_static("private, no-store"),
        );
    }
    res
}

fn create_router(state: AppState) -> Router {
    Router::new()
        .route("/api/health", get(health::health_check))
        .nest("/api/auth", auth::router())
        .nest("/api/generator", generator::router())
        .nest("/api/user", user::router())
        .nest("/api/keys", metastocker_backend::handlers::keys::router())
        .nest("/api/admin", metastocker_backend::handlers::admin::router())
        .layer(middleware::from_fn(default_cache_control))
        .with_state(state)
}

async fn handler(req: Request, router: Router) -> Result<Response<ResponseBody>, Error> {
    let (parts, body) = req.into_parts();
    let axum_req = HttpRequest::from_parts(parts, Body::new(body));

    let axum_res = router
        .clone()
        .oneshot(axum_req)
        .await
        .map_err(|e| Error::from(e.to_string()))?;

    let (res_parts, res_body) = axum_res.into_parts();
    let bytes = axum::body::to_bytes(res_body, usize::MAX)
        .await
        .map_err(|e| Error::from(e.to_string()))?;

    Ok(Response::from_parts(res_parts, ResponseBody::from(bytes)))
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
        .init();

    let pool = db::init_pool().await;
    let state = AppState::new(pool);

    // Seed default environment keys from env vars
    let seeded = seed_default_keys(&state).await;
    if seeded {
        println!("🔑 Seeded default AI API keys from environment variables");
    }

    let router = create_router(state);

    // If running in AWS Lambda / Vercel Serverless environment
    if env::var("AWS_LAMBDA_RUNTIME_API").is_ok() || env::var("_LAMBDA_SERVER_PORT").is_ok() || env::var("VERCEL").is_ok() {
        let r = router.clone();
        run(service_fn(move |req| {
            let router = r.clone();
            async move { handler(req, router).await }
        })).await?;
    } else {
        let port = env::var("PORT").unwrap_or_else(|_| "8080".to_string());
        let addr = format!("127.0.0.1:{}", port);
        let listener = tokio::net::TcpListener::bind(&addr).await?;
        println!("🚀 MetaStocker Rust backend listening locally on http://{}", addr);
        axum::serve(listener, router).await?;
    }

    Ok(())
}

async fn seed_default_keys(state: &AppState) -> bool {
    let mut added = false;
    let mut pool = state.key_pool.write().await;

    // Read default AI provider keys from environment variables
    // Gemini
    if let Ok(key) = std::env::var("GEMINI_API_KEY") {
        if !key.is_empty() {
            let id = uuid::Uuid::new_v4().to_string();
            let new_key = metastocker_backend::ai::ManagedApiKey::new(id.clone(), metastocker_backend::ai::ProviderType::Gemini, key, "gemini-default".to_string());
            pool.add_or_update(new_key.clone());
            added = true;
        }
    }

    // OpenAI
    if let Ok(key) = std::env::var("OPENAI_API_KEY") {
        if !key.is_empty() {
            let id = uuid::Uuid::new_v4().to_string();
            let new_key = metastocker_backend::ai::ManagedApiKey::new(id.clone(), metastocker_backend::ai::ProviderType::OpenAI, key, "openai-default".to_string());
            pool.add_or_update(new_key.clone());
            added = true;
        }
    }

    // OpenRouter
    if let Ok(key) = std::env::var("OPENROUTER_API_KEY") {
        if !key.is_empty() {
            let id = uuid::Uuid::new_v4().to_string();
            let new_key = metastocker_backend::ai::ManagedApiKey::new(id.clone(), metastocker_backend::ai::ProviderType::OpenRouter, key, "openrouter-default".to_string());
            pool.add_or_update(new_key.clone());
            added = true;
        }
    }

    // Mistral
    if let Ok(key) = std::env::var("MISTRAL_API_KEY") {
        if !key.is_empty() {
            let id = uuid::Uuid::new_v4().to_string();
            let new_key = metastocker_backend::ai::ManagedApiKey::new(id.clone(), metastocker_backend::ai::ProviderType::Mistral, key, "mistral-default".to_string());
            pool.add_or_update(new_key.clone());
            added = true;
        }
    }

    // Groq
    if let Ok(key) = std::env::var("GROQ_API_KEY") {
        if !key.is_empty() {
            let id = uuid::Uuid::new_v4().to_string();
            let new_key = metastocker_backend::ai::ManagedApiKey::new(id.clone(), metastocker_backend::ai::ProviderType::Groq, key, "groq-default".to_string());
            pool.add_or_update(new_key.clone());
            added = true;
        }
    }

    added
}
