# Full Architectural & Single-Deployment Plan
## React (Vite) Frontend + Rust (Axum) Serverless Backend on Vercel

---

## 1. Vision & Strategy

This document outlines the end-to-end plan to transform **TagGen** from a Next.js application into a **Pure React (Vite SPA)** frontend backed by a **Rust (Axum)** serverless backend, hosted as a **single deployment on Vercel**.

### Key Advantages
* **Single Deployment (Monorepo)**: 1 Git repository, 1 `git push`, 1 Vercel project.
* **Unified Domain (Zero CORS)**: Both the frontend (`/`) and backend (`/api/*`) live on the same origin (e.g., `taggen.vercel.app`), eliminating CORS configuration and complex proxy management.
* **Pure React**: Fast, predictable client-side React SPA with Vite, removing Next.js server-component constraints.
* **Bare-Metal Rust Speed**: Native performance for cryptography, hashing, image analysis, batch transformations, and metadata generation.
* **Zero Infrastructure Overhead**: Fully serverless on Vercel with minimal cold-start times (~50-100ms for compiled Rust binary) and automated global CDN distribution.

---

## 2. System Architecture

```
                               ┌───────────────────────────────────────────────┐
                               │                Vercel Platform                │
                               └───────────────────────┬───────────────────────┘
                                                       │
                           ┌───────────────────────────┴───────────────────────────┐
                           │                                                       │
                           ▼                                                       ▼
            ┌─────────────────────────────┐                         ┌─────────────────────────────┐
            │    Frontend: React SPA      │                         │    Backend: Rust (Axum)     │
            │       (Vite + React 19)     │                         │     Serverless Function     │
            ├─────────────────────────────┤                         ├─────────────────────────────┤
            │ • React Router v6/v7        │                         │ • Axum 0.7                  │
            │ • Tailwind CSS v4           │                         │ • Tokio Async Runtime       │
            │ • Lucide React Icons        │                         │ • lambda_http / vercel_rt   │
            │ • Fast Client Hot-Reload    │                         │ • Serde (JSON)              │
            │ • OPFS / IndexedDB          │                         │ • SQLx (PostgreSQL Pool)    │
            └─────────────────────────────┘                         └─────────────────────────────┘
                           │                                                       ▲
                           │                   Calls /api/*                        │
                           └───────────────────────────────────────────────────────┘
                                                       │
                                                       ▼
                                            ┌─────────────────────┐
                                            │ PostgreSQL Database │
                                            │  (Neon / Supabase)  │
                                            └─────────────────────┘
```

---

## 3. Directory Layout in the Single Repository

```
TagGen/
├── api/                           # Rust Serverless Backend Source
│   ├── Cargo.toml                 # Rust dependencies (axum, tokio, lambda_http, serde, sqlx)
│   ├── main.rs                    # Axum serverless gateway & router entrypoint
│   ├── handlers/                  # Modular route handlers
│   │   ├── mod.rs
│   │   ├── auth.rs                # Login, register, JWT session validation
│   │   ├── user.rs                # Profile, API keys, tier limits & usage
│   │   ├── generator.rs           # Prompt & metadata generation engine
│   │   └── health.rs              # System health check & diagnostics
│   └── models/                    # Data models & SQLx queries
│       ├── mod.rs
│       └── user.rs
│
├── src/                           # Pure React (Vite) Frontend
│   ├── main.tsx                   # React root entry
│   ├── App.tsx                    # React Router provider & route tree
│   ├── components/                # Existing UI components (reused directly)
│   │   ├── generator/             # GeneratorWorkspace, ActionPanel, FileGrid, MetadataPanel
│   │   ├── navbar/                # Navbar, Logo, UserMenu
│   │   ├── albums/                # AlbumCard, AlbumControls, EmptyState
│   │   └── common/                # FeaturePlaceholder, Modals, Toasts
│   ├── pages/                     # Routed pages (React Router)
│   │   ├── HomePage.tsx           # Marketing landing page
│   │   ├── GeneratorPage.tsx      # Main TagGen workspace
│   │   ├── AlbumsPage.tsx         # User albums
│   │   ├── EventsPage.tsx         # Seasonal events calendar
│   │   ├── PromptsPage.tsx        # AI prompts library
│   │   ├── UpscalerPage.tsx       # AI image upscaler
│   │   ├── StockTrackerPage.tsx   # Contributor portfolio tracker
│   │   └── PreferencesPage.tsx    # API keys & settings
│   └── lib/                       # Client utilities (OPFS, storage, IndexedDB, rules)
│
├── public/                        # Static assets, icons, ghostscript wasm
├── index.html                     # Vite SPA entry HTML
├── vite.config.ts                 # Vite bundler config with /api proxy for local dev
├── vercel.json                    # Single-deployment routing & build definition
└── package.json                   # Frontend npm dependencies (React 19, Tailwind, Vite)
```

---

## 4. Single-Deployment Configuration

### 4.1 Vercel Unified Build (`vercel.json`)

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "buildCommand": "vite build",
  "outputDirectory": "dist",
  "functions": {
    "api/main.rs": {
      "runtime": "vercel-rust@latest"
    }
  },
  "routes": [
    {
      "src": "/api/(.*)",
      "dest": "/api/main.rs"
    },
    {
      "src": "/(.*)",
      "dest": "/index.html"
    }
  ]
}
```

### 4.2 How Vercel Processes the Deployment
1. **Frontend**: Vercel executes `vite build`, bundling React into the `dist/` directory and serving it through Vercel's Edge CDN.
2. **Backend**: Vercel detects `api/main.rs`, downloads the Rust toolchain, runs `cargo build --release`, and bundles the Axum router into a single optimized AWS Lambda / Vercel Serverless Function.
3. **Routing**: Any request starting with `/api/` goes directly to the Axum binary. Any other path serves the React SPA `index.html`.

---

## 5. Backend Implementation: Axum Serverless Gateway

### 5.1 Cargo Configuration (`api/Cargo.toml`)
```toml
[package]
name = "taggen-backend"
version = "0.1.0"
edition = "2021"

[dependencies]
axum = "0.7"
tokio = { version = "1", features = ["full"] }
lambda_http = { version = "0.13", default-features = false, features = ["apigw_rest"] }
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
tower = { version = "0.4", features = ["util"] }
tower-http = { version = "0.5", features = ["cors", "trace"] }
tracing = "0.1"
sqlx = { version = "0.8", features = ["runtime-tokio-rustls", "postgres", "chrono", "uuid"] }
jsonwebtoken = "9"
bcrypt = "0.15"
```

### 5.2 Axum Gateway Code (`api/main.rs`)
```rust
use axum::{
    routing::{get, post},
    Router, Json, response::IntoResponse,
};
use lambda_http::{run, Error};
use serde::{Deserialize, Serialize};
use serde_json::json;

#[derive(Serialize)]
struct HealthResponse {
    status: &'static str,
    engine: &'static str,
    framework: &'static str,
    version: &'static str,
}

async fn health_check() -> impl IntoResponse {
    Json(HealthResponse {
        status: "ok",
        engine: "rust",
        framework: "axum",
        version: "0.1.0",
    })
}

// Axum Router with all API endpoints
fn create_router() -> Router {
    Router::new()
        .route("/api/health", get(health_check))
        // Future route modules:
        // .route("/api/auth/login", post(handlers::auth::login))
        // .route("/api/auth/register", post(handlers::auth::register))
        // .route("/api/user/profile", get(handlers::user::get_profile))
        // .route("/api/tier-limits", get(handlers::user::get_tier_limits))
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    // When running under Vercel Serverless, lambda_http routes incoming events to Axum
    run(create_router()).await
}
```

---

## 6. Frontend Implementation: Pure React (Vite)

### 6.1 Vite Configuration (`vite.config.ts`)
Configured to seamlessly proxy `/api` requests to the local Axum server during development:
```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 3000,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8080",
        changeOrigin: true,
      },
    },
  },
});
```

### 6.2 React Router Structure (`src/App.tsx`)
```tsx
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ActionPanel } from "./components/generator/ActionPanel";
import Navbar from "./components/navbar/Navbar";
import GeneratorPage from "./pages/GeneratorPage";
import AlbumsPage from "./pages/AlbumsPage";
import EventsPage from "./pages/EventsPage";
import PromptsPage from "./pages/PromptsPage";
import UpscalerPage from "./pages/UpscalerPage";
import StockTrackerPage from "./pages/StockTrackerPage";

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        <Navbar />
        <div className="flex-1 flex min-h-0 overflow-hidden relative p-1 md:p-1.5 gap-1 md:gap-1.5">
          <ActionPanel />
          <main className="flex-1 min-w-0 flex flex-col h-full overflow-y-auto">
            <Routes>
              <Route path="/" element={<Navigate to="/generator" replace />} />
              <Route path="/generator" element={<GeneratorPage />} />
              <Route path="/albums" element={<AlbumsPage />} />
              <Route path="/events" element={<EventsPage />} />
              <Route path="/prompts" element={<PromptsPage />} />
              <Route path="/upscaler" element={<UpscalerPage />} />
              <Route path="/upscaller" element={<Navigate to="/upscaler" replace />} />
              <Route path="/stock-tracker" element={<StockTrackerPage />} />
            </Routes>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
}
```

---

## 7. Migration Roadmap (Step-by-Step)

| Step | Action | Impact on Current Site |
|---|---|---|
| **Step 1** | **Build the Axum Gateway (`api/main.rs`)** | **Zero Risk** — Created in `api/` directory; Next.js continues serving existing traffic. |
| **Step 2** | **Scaffold Vite & React Router** | **Zero Risk** — Configured side-by-side using `src/` without touching `app/`. |
| **Step 3** | **Port Core UI Components** | Replaces `next/link` with React Router `<Link>` and navigation hooks. |
| **Step 4** | **Port Authentication & Database Queries** | Replaces NextAuth with lightweight Rust JWT cookie auth + SQLx PostgreSQL pool. |
| **Step 5** | **Switch `vercel.json` & Final Verification** | Test single deployment build (`vite build` + `cargo build --release`) and deploy to Vercel. |

---

## 8. Summary Checklist Before Starting

1. **Host Target**: Vercel (Single Project).
2. **Git Strategy**: 1 repository, single commit/push pipeline.
3. **Frontend**: Vite + React 19 + Tailwind CSS v4 + React Router.
4. **Backend**: Rust + Axum 0.7 + Tokio + `lambda_http`.
5. **Database**: PostgreSQL (Neon / Supabase) via Rust `sqlx`.
