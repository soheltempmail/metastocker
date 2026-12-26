# TagGen Architecture & Agent Rules

This project is a **Next.js 14 + TypeScript** application.

## Technology Stack
- **Frontend**: Next.js 14 + React 18 located in `src/`
- **Styling**: Tailwind CSS v4
- **Backend**: Next.js API routes in `src/pages/api/` (Node.js runtime, TypeScript). Shared server helpers live in `src/lib/server/` (Supabase service-role client, JWT auth, tier limits).
- **Database & Storage**: Supabase (PostgreSQL + Supabase Storage) + Browser IndexedDB / OPFS
- **Deployment**: Single unified deployment via `vercel.json` (zero CORS between frontend and `/api/*`)

Client-side image processing (SHA-256, perceptual hashing, Lanczos-3 downscaling) lives in
`src/lib/wasm/stockEngine.ts` as plain TypeScript. There is no Rust or WASM image engine.
