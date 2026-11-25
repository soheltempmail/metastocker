# TagGen Architecture & Agent Rules

This project is a **Next.js + Rust (Axum)** application.

## Technology Stack
- **Frontend**: Next.js React 19 located in `src/`
- **Styling**: Tailwind CSS v4
- **Backend**: Rust (Axum 0.7) located in `api/` (binary `taggen-backend`)
- **Database & Storage**: Supabase (PostgreSQL + Supabase Storage) + Browser IndexedDB / OPFS
- **Deployment**: Single unified deployment via `vercel.json` (zero CORS between frontend and `/api/*`)
