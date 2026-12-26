# Web API → Rust on Vercel: Migration Plan

## Current state (checked)

- One Next.js 14 app at the repository root (Pages Router, React 18 SPA).
- Backend = 23 Next.js API routes in `src/pages/api/` using TypeScript + `@supabase/supabase-js`.
  Shared server helpers live in `src/lib/server/`:
  `supabaseAdmin.ts`, `auth.ts`, `jwt.ts`, `rows.ts`, `adminData.ts`, `tierLimits.ts`, `tokenQuota.ts`.
- External services: Supabase Postgres (service-role key), Supabase Auth not used server-side,
  Google OAuth (token exchange + userinfo), bcrypt password hashes, HS256 JWTs in cookies/bearer.
- Frontend calls `/api/*` same-origin. No CORS layer.
- Deployment: single root `vercel.json` (`framework: nextjs`).
- Client image processing (`src/lib/wasm/stockEngine.ts`) is TypeScript in the browser — not in scope.
- The repo was already split once from a Rust backend; per `DEPLOYMENT_PLAN.md` it was removed earlier.

## Target architecture

Monorepo with **one Vercel project** using Vercel Services (zero browser CORS: `/api/*` is
routed to the Rust service on the same domain):

```
/
  package.json              root scripts
  vercel.json               services (frontend + backend) and top-level rewrites
  frontend/                 Next.js 14 app (unchanged UI, moved from root)
    src/ public/ scripts/ next.config.mjs ...
    next.config.mjs          optional dev-only /api rewrite when RUST_API_URL is set
  backend/                  Rust + Axum crate, Vercel Rust runtime (beta, official)
    Cargo.toml
    api/axum.rs               single Vercel Function: Axum Router + VercelLayer
    src/                      shared modules + route handlers
```

- **Vercel project**: Root Directory = repo root. Root `vercel.json`:
  - `services.frontend` → `root: frontend/`, framework Next.js.
  - `services.backend` → `root: backend/`, native Rust runtime, function at `/api/axum`.
  - Top-level rewrites: `/api/(.*)` → `{ service: backend, path: /api/axum }`,
    `/(.*)` → `{ service: frontend }`.
- **Env** (shared by both services, set once): `NEXT_PUBLIC_*`, `NEXT_PUBLIC_SUPABASE_URL`/
  `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET` (or `AUTH_SECRET` /
  `NEXTAUTH_SECRET`), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_USERNAME`,
  `ADMIN_PASSWORD`, `ADMIN_EMAILS`, `PUBLIC_SITE_URL` (for the Google redirect URI),
  optional `DATABASE_URL` (region label only). `RUST_API_URL` is only for local dev.
- Rust runtime: official `vercel_runtime = "2"` (axum feature) — one function handles all
  `/api/*` paths through Axum routing; avoids the 12-function Hobby limit.

## Backend port decisions

| TS dependency | Rust replacement |
| --- | --- |
| `@supabase/supabase-js` | `reqwest` calls to Supabase PostgREST (`/rest/v1`) with service-role key |
| `bcryptjs` | `bcrypt` crate (compatible `$2a/$2b` hashes) |
| `node:crypto` HMAC JWT | `jsonwebtoken` (HS256), same secret order and claims |
| `randomUUID` | `uuid` v4 |
| `Date` helpers | `chrono` (RFC 3339 ISO strings; `toMs` numeric output) |
| Next cookies/headers | Axum `HeaderMap` helpers, same cookie names/attributes |

Routes are ported 1:1 (paths, methods, status codes, JSON shapes, cookies, error strings):

- Health: `GET /api/health`
- Auth: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`,
  `GET /api/auth/me`, `GET /api/auth/callback/google`
- User: `GET /api/user/profile`, `GET /api/user/tier-limits`,
  `GET /api/user/token-quota`, `POST /api/user/token-quota/consume`,
  `GET|POST|PUT /api/user/api-keys`
- Admin: `GET /api/admin/admins`, `POST /api/admin/login`, `GET /api/admin/me`,
  `GET /api/admin/payments`, `POST /api/admin/payments/status`,
  `GET /api/admin/system-health`, `GET|POST /api/admin/tier-limits`,
  `DELETE /api/admin/users/{user_id}`, `GET /api/admin/users/{user_id}/profile`,
  `POST /api/admin/users/block`, `GET /api/admin/users/details`,
  `GET /api/admin/users`, `POST /api/admin/users/tier`

Server behavior preserved: admin check (tier `admin`, `ADMIN_EMAILS`, `users.is_admin`),
30-day session cookies, quota JWT cookie/header flow, tier limit defaults + 60s cache,
multi-account annotation, offline fallbacks when no DB is configured.

## Steps

1. Move Next.js app files into `frontend/` (git mv); leave root docs/scripts pointing at it.
2. Add root `package.json` scripts; add optional dev-only `/api/*` rewrite in `frontend/next.config.mjs`.
3. Create `backend/` crate with shared modules and all route handlers.
4. Add root `vercel.json` services + rewrites and `backend/api/axum.rs`; keep local `cargo run --bin axum` server.
5. Remove old TS API routes + server helpers from frontend (they are replaced).
6. Verify: `cargo build`, local HTTP checks on safe GET endpoints, `npm run build` in frontend.
7. Update `AGENTS.md`, `DEPLOYMENT_PLAN.md`, `.gitignore`, add `.env.example`.

## Rollback

Each side is independent: the old TS routes stay in git history; revert the commit or redeploy
the previous Vercel build. The database schema is not changed.
