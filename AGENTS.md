# TagGen Architecture & Agent Rules

This project is a **monorepo**: Next.js frontend + Rust backend, deployed as one Vercel project.

## Repository Layout
- **`frontend/`** — Next.js 14 (Pages Router) + React 18 + Tailwind CSS v4. UI only; it has no
  API routes. `frontend/src/pages/api` and `frontend/src/lib/server` were removed when the backend
  moved to Rust.
- **`backend/`** — Rust (Axum) API, one Vercel Function (`api/axum.rs`) using the official
  `vercel_runtime` 2 crate with `VercelLayer`. Shared code lives in `backend/src/`.
  Vercel routes `/api/*` to the backend service (path `/api/axum`); Axum matches the original
  `/api/*` path. Root `vercel.json` defines both services with Vercel Services.

## Data & Services
- Supabase PostgreSQL through PostgREST (`reqwest`) with the service-role key, same as before.
- HS256 JWTs (`jsonwebtoken`), bcrypt password hashes (`bcrypt`), cookies unchanged
  (`taggen_session`, `taggen_auth_token`, `taggen_token_jwt`).
- Local device storage: IndexedDB / OPFS in the browser.

## Routing / CORS
- The browser always calls same-origin `/api/*`. Root `vercel.json` rewrites `/api/(.*)` to the
  `backend` service and everything else to the `frontend` service. No browser CORS.
- `frontend/next.config.mjs` proxies `/api/:path*` to `RUST_API_URL` only when that env var is
  set, for local dev with a separate backend.

## Client-side image processing
EXIF reading (piexifjs), image conversion/resizing (canvas) and vector rasterization
(WASM Ghostscript) run in the browser from `frontend/src/lib/` (TypeScript / WASM).
There is no server-side image engine. Files are never sent to the backend for these steps.

## Local Development
- Env files live at the repo root: `.env.local` (and `.env.vercel`). Never commit them.
- Backend: `cd backend && VERCEL_DEV_PORT=8787 cargo run --bin axum` (loads root `.env.local`).
- Frontend: `cd frontend && npm run dev` (loads root `.env.local`; set `RUST_API_URL=http://127.0.0.1:8787` there for a separate backend).
- Both together: `vercel dev --local` (uses root `vercel.json` services).
- Root scripts: `npm run dev:frontend`, `npm run dev:backend`, `npm run build:backend`.
