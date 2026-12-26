# Deployment Plan

## Architecture (monorepo, one Vercel project)

```
/
  package.json              root scripts
  vercel.json               Vercel Services: defines frontend + backend, public routing
  frontend/                 Next.js 14 SPA + static assets (service "frontend")
  backend/                  Rust Axum API on the Vercel Rust runtime (service "backend")
    Cargo.toml
    api/axum.rs             single Vercel Function: Axum Router + VercelLayer
    src/                    shared modules + route handlers
```

- **Single Vercel project**, root directory = repository root. `vercel.json` at the root uses
  **Vercel Services** (Beta) to build `frontend/` and `backend/` separately and deploy them
  together on one domain.
- **Routing** (root `vercel.json`): top-level rewrites run in order.
  - `/api/(.*)` (and `/api`) → service `backend`, route path `/api/axum`. The Rust function
    still receives the original path, and Axum matches `/api/*`.
  - `/(.*)` → service `frontend` (Next.js pages and static assets).
  - The browser always calls same-origin `/api/*`. There is no CORS layer and no
    `RUST_API_URL` in production.
- **Backend**: `backend/api/axum.rs` is the single Vercel Function. It builds the Axum router
  from `taggen_backend::routes::app()` and adapts it with `vercel_runtime::axum::VercelLayer`.
- **Frontend**: `frontend/next.config.mjs` only proxies `/api/*` when `RUST_API_URL` is set,
  for local dev with a separate backend. On Vercel the root rewrites handle `/api/*`.
- **Database**: Supabase Postgres via PostgREST (`reqwest` + service-role key).
- **Storage**: Supabase Storage + browser IndexedDB / OPFS.
- **Client image processing**: `frontend/src/lib/wasm/stockEngine.ts` (TypeScript, Web Crypto,
  Canvas, Ghostscript WASM). Unchanged.

## API Surface (all in Rust, `backend/src/routes/`)

| Area | Routes |
| --- | --- |
| Health | `/api/health` |
| Auth | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/callback/google` |
| User | `/api/user/profile`, `/api/user/tier-limits`, `/api/user/token-quota`, `/api/user/token-quota/consume`, `/api/user/api-keys` (GET/POST/PUT) |
| Admin | `/api/admin/admins`, `/api/admin/login`, `/api/admin/me`, `/api/admin/system-health`, `/api/admin/tier-limits` (GET/POST), `/api/admin/payments`, `/api/admin/payments/status`, `/api/admin/users`, `/api/admin/users/details`, `/api/admin/users/tier`, `/api/admin/users/block`, `/api/admin/users/{user_id}`, `/api/admin/users/{user_id}/profile` |

Sessions are HS256 JWTs returned as a bearer token by `/api/auth/login` and
`/api/auth/register`, mirrored into `taggen_session` / `taggen_auth_token` cookies.

## Environment Variables (one Vercel project, shared by both services)

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
NEXT_PUBLIC_GOOGLE_CLIENT_ID
NEXT_PUBLIC_SITE_URL / NEXT_PUBLIC_APP_URL
SUPABASE_SERVICE_ROLE_KEY
JWT_SECRET            # or AUTH_SECRET / NEXTAUTH_SECRET
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
PUBLIC_SITE_URL       # site origin, used to build the Google redirect URI
ADMIN_USERNAME
ADMIN_PASSWORD
ADMIN_EMAILS
DATABASE_URL          # optional, region label for the health panel
```

The service-role key must stay server-side only. `RUST_API_URL` is not needed on Vercel.
Without the service-role key, routes use the same offline fallbacks as the old TypeScript
handlers.

## Vercel Setup

1. Import the repo as **one** Vercel project. Root Directory = repository root.
   No framework preset is needed; root `vercel.json` defines the two services.
   (Framework, build and function settings live inside each service, not at top level.)
2. Set the environment variables above for the project.
3. Deploy. Vercel builds both services and serves them from one URL:
   `/api/*` goes to Rust, everything else goes to Next.js.
4. Update Google OAuth authorized redirect URIs to
   `https://<domain>/api/auth/callback/google`.

## Local Development

```bash
# Run both services together (needs Vercel CLI). Uses root vercel.json.
vercel dev --local

# Or run them separately:
# Backend (Axum, port 8787). Env files live at the repo root: .env.local
cd backend && VERCEL_DEV_PORT=8787 cargo run --bin axum
# Frontend (Next dev proxy to the backend via RUST_API_URL)
cd frontend && RUST_API_URL=http://127.0.0.1:8787 npm run dev

# Production builds
cd backend && cargo build --release --bin axum
cd frontend && npm run build
```

Root shortcuts: `npm run dev:frontend`, `npm run dev:backend`, `npm run build:frontend`,
`npm run build:backend`.

## Notes

- The old Next.js API routes and `src/lib/server` TypeScript helpers are removed; they remain
  in git history. The database schema is unchanged.
- Vercel Services are in Beta on all plans. The Rust runtime is also in Beta.
- Prebuilt Rust deployments need a Linux/macOS build machine; deploying source for Vercel to
  build works from Windows.
