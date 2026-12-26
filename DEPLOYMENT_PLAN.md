# Deployment Plan

## Current Architecture

Metastocker is a single Next.js 14 (Pages Router) deployment on Vercel.

- **Frontend**: React 18 SPA served by the catch-all page `src/pages/[[...slug]].tsx`
- **Backend**: Next.js API routes in `src/pages/api/`
- **Database**: Supabase PostgreSQL, accessed through `@supabase/supabase-js` with the service-role key
- **Storage**: Supabase Storage
- **Local device storage**: IndexedDB / OPFS on the client

There is no separate server process and no CORS layer: the browser and the API share one
origin, so all `/api/*` calls are same-origin requests.

> Historical note: the project previously used a Rust (Axum) backend under `api/`.
> It has been removed and replaced by the Next.js API routes described here.

## API Surface

| Area | Routes |
| --- | --- |
| Health | `/api/health` |
| Auth | `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/callback/google` |
| User | `/api/user/profile`, `/api/user/tier-limits`, `/api/user/token-quota`, `/api/user/token-quota/consume`, `/api/user/api-keys` |
| Admin | `/api/admin/login`, `/api/admin/me`, `/api/admin/system-health`, `/api/admin/admins`, `/api/admin/tier-limits`, `/api/admin/payments`, `/api/admin/payments/status`, `/api/admin/users`, `/api/admin/users/details`, `/api/admin/users/tier`, `/api/admin/users/block`, `/api/admin/users/[user_id]`, `/api/admin/users/[user_id]/profile` |

Sessions are HS256 JWTs returned as a bearer token by `/api/auth/login` and
`/api/auth/register`, mirrored into the `taggen_session` cookie by the client.

## Environment Variables

Required in Vercel (and in `.env.local` for development):

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
DATABASE_URL
JWT_SECRET            # or AUTH_SECRET / NEXTAUTH_SECRET
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
NEXT_PUBLIC_GOOGLE_CLIENT_ID
ADMIN_USERNAME
ADMIN_PASSWORD
ADMIN_EMAILS
```

The service-role key must stay server-side only. API routes return a controlled error when
it is missing instead of exposing configuration details.

## Local Development

```bash
npm install
npm run dev      # next dev on http://localhost:3000
npm run build    # production build
npm run preview  # next start
```

## Deployment

`vercel.json` sets `factory: nextjs`, the build command, and static cache headers. Vercel
builds and serves both the SPA and the API routes from the same deployment; no rewrites to
an external backend are needed.

## Client-Side Image Processing

SHA-256 checksums, perceptual dHash duplicate detection, and Lanczos-3 AI downscaling run
entirely in the browser from `src/lib/wasm/stockEngine.ts` (TypeScript, Web Crypto and
Canvas). No Rust toolchain or WASM image module is involved.
