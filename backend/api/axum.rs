// Vercel function entry. Wraps the Axum app with the Vercel runtime layer.
use taggen_backend::routes::app;
use tower::ServiceBuilder;
use vercel_runtime::{Error, axum::VercelLayer};

#[tokio::main]
async fn main() -> Result<(), Error> {
    // Local development only; on Vercel the env vars come from the project settings.
    // Env files live at the repo root (one level above backend/).
    for file in [".env.local", ".env"] {
        let _ = dotenvy::from_filename(file);
        let _ = dotenvy::from_filename(format!("../{file}"));
    }

    let router = app();

    let service = ServiceBuilder::new()
        .layer(VercelLayer::new())
        .service(router);

    vercel_runtime::run(service).await
}
