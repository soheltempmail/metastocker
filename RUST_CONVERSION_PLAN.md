# MetaStocker (TagGen) — Expanded Rust Conversion Plan

## Current State

The initial API migration from Next.js API routes to Rust (`backend/`) is **complete**:

- **`backend/`** — Rust (Axum 0.8) single Vercel Function (`api/axum.rs` via `vercel_runtime` 2), covering health, auth, Google OAuth, user profile/tier/quota/API keys, and admin routes against Supabase PostgREST.
- **`frontend/`** — Next.js 14 SPA still holds all client-side media processing, binary metadata embedding/reading, upload security validation, CSV/ZIP export, PostScript parsing, prompt building, and AI provider orchestration in TypeScript.

### Progress Snapshot

No conversion phase has started yet (verified Dec 29, 2026):

- No root `Cargo.toml` workspace. `backend/Cargo.toml` is a standalone crate (edition 2024).
- No `crates/` directory, no `taggen-core`, no `taggen-wasm`, no `frontend/public/wasm/`.
- No `frontend/src/lib/wasm/loader.ts`. `frontend/package.json` still has `jszip`, `piexifjs`, `@types/piexifjs`.
- No `backend/src/routes/generator.rs`. The backend serves only `/api/health`, auth, user, and admin routes.
- The browser still calls Gemini, OpenAI, OpenRouter, Mistral, and Groq directly.

### Remaining TypeScript Modules Worth Moving to Rust

Line counts are from the current files.

| Current TS file | Lines | Best Rust target |
| --- | ---: | --- |
| `frontend/src/lib/generator/providerClient.ts` | 795 | Backend Axum (prompt/parsing/proxy) |
| `frontend/src/lib/media/vector.ts` | 468 | Browser WASM (preview extraction/parser) |
| `frontend/src/lib/metadata/embed.ts` | 419 | Browser WASM |
| `frontend/src/lib/generator/keyRotation.ts` | 366 | Backend Axum (key test + model discovery + rotation rules) |
| `frontend/src/lib/wasm/stockEngine.ts` | 326 | Browser WASM |
| `frontend/src/lib/export/directImport.ts` | 326 | Keep TS path; byte embed via WASM |
| `frontend/src/lib/media/validation.ts` | 285 | Browser WASM (shared rules) |
| `frontend/src/lib/generator/tokenQuota.ts` | 201 | Backend Axum (already has quota routes) |
| `frontend/src/lib/export/csvExport.ts` | 196 | Shared crate → Browser WASM |
| `frontend/src/lib/media/png.ts` | 176 | Browser WASM |
| `frontend/src/lib/media/ghostscript.ts` | 159 | Keep TS/WASM runtime |
| `frontend/src/lib/export/zipExport.ts` | 148 | Browser WASM |
| `frontend/src/lib/media/grid.ts` | 146 | Browser WASM (optional) |
| `frontend/src/lib/media/thumbnail.ts` | 134 | Browser WASM (optional) |
| `frontend/src/lib/metadata/exif.ts` | 111 | Browser WASM |
| `frontend/src/lib/generator/promptBuilder.ts` | 82 | Backend Axum |
| `frontend/src/lib/media/video.ts` | 65 | Keep TS (`<video>` frame seeking) |

---

## Target Architecture (Two Rust Targets + Thin TS Shell)

```text
/
  Cargo.toml                 Rust workspace root
  crates/
    taggen-core/             Pure Rust library (no DOM, no network):
                             CSV rules, keyword sanitizer, upload validation,
                             metadata parsing, shared types & delay policy
    taggen-wasm/             cdylib compiled with wasm-pack → frontend/public/wasm/
                             image resampling, dHash, SHA-256, PNG alpha/flatten,
                             EXIF/XMP embed & read, CSV/ZIP builder, EPS preview scan
  backend/                   Existing Axum API on Vercel (depends on taggen-core)
  frontend/                  Next.js 14 UI + browser API glue only
```

### Design Principles

- **Zero server media uploads**: All file bytes stay in the user's browser; binary processing moves to **Rust → WebAssembly (`taggen-wasm`)**, never the Vercel function.
- **No Vercel Hobby limit impact**: `backend/` stays a single Axum Vercel Function (`/api/axum`).
- **One source of truth**: Validation rules, metadata truncation/keyword rules, CSV formatting, and delay tiers live once in `taggen-core` and are reused by both `backend/` and `taggen-wasm`.
- **Safe rollout**: Keep existing TS implementations behind a thin wrapper until each WASM/backend module passes parity tests.

---

## Conversion Phases

### Phase 0 — Cargo Workspace & WASM Build Pipeline

1. Convert root into a Cargo workspace including `backend/`, `crates/taggen-core`, and `crates/taggen-wasm`.
2. Add `taggen-wasm` (`wasm-bindgen`, `js-sys`, `web-sys` only where needed, `opt-level = "s"`, `lto = true`, `wasm-opt -Oz` if available).
3. Add a root script (`npm run build:wasm`) outputting `frontend/public/wasm/taggen_wasm.js` + `.wasm` (mirroring the existing `/ghostscript` runtime-loading pattern so Next.js/webpack never mangles WASM imports).
4. Add a lazy singleton loader (`frontend/src/lib/wasm/loader.ts`) that loads `taggen_wasm` once on demand and falls back gracefully if WebAssembly fails to load.

### Phase 1 — Shared Core Rules (`crates/taggen-core`)

Move pure, deterministic logic out of TypeScript first so both targets share it:

- **CSV generation & keyword rules** (`csvExport.ts`):
  - Generic layout (`Filename`, `Title`, `Description`, `Keywords` — columns A/B/C/D) plus Adobe/Shutterstock/Freepik layouts.
  - Word-boundary truncation, newline collapsing, UTF-8 BOM, RFC-4180 quoting, deduplication, and single-word keyword enforcement.
- **Response parser & sanitizer** (`providerClient.ts` → `cleanAndParseMetadataResponse`, `truncateAtWord`, `buildLocalMetadata`):
  - Robust JSON extraction from LLM outputs and deterministic local fallback generation.
- **Upload policy constants & filename checks** (`validation.ts`):
  - Strict extension allowlist (`.jpg`, `.jpeg`, `.png`, `.webp`, `.eps`, `.ai`, `.svg`, `.mp4`, `.mov`, `.webm`).
  - Double-extension / phishing filename detection (`.html.jpg`, `.exe.png`, `.php.svg`, etc.).
  - MIME-to-extension compatibility table.
- **Request pacing policy**:
  - There is no `getGenerationDelayMs` function today. The policy is duplicated in two places:
    `frontend/src/screens/GeneratorPage.tsx` (actual pacing) and
    `frontend/src/components/generator/ProcessingConfirmModal.tsx` (ETA estimate).
  - Actual pacing in `GeneratorPage.tsx`: `0` keys → `250` ms, `1-2` keys → `6_000` ms,
    `3-4` keys → `3_000` ms, `5+` keys → `1_500` ms.
  - ETA estimate in `ProcessingConfirmModal.tsx`: `0` keys → `250` ms, `1-2` keys → `10_000` ms,
    `3-4` keys → `5_000` ms, `5+` keys → `3_000` ms.
  - Move both into one `taggen-core` policy function so the two lists cannot drift.

### Phase 2 — Image & Hash Engine (`crates/taggen-wasm`)

Replaces `frontend/src/lib/wasm/stockEngine.ts` (326 lines) and `frontend/src/lib/media/png.ts` (176 lines):

- **Lanczos-3 separable resampler** operating directly on `&[u8]` RGBA slices in linear WASM memory (significantly faster than JS typed-array loops for large DSLR photos).
- **64-bit dHash perceptual hash** + Hamming distance (`u64::count_ones` single CPU instruction).
- **SHA-256** checksum via `sha2` crate (synchronous, no Web Crypto overhead for batched buffers).
- **PNG alpha detection & white-matte flattening** in Rust (avoids redundant canvas readbacks where raw PNG bytes are already in memory).

### Phase 3 — Binary Metadata Embedder & Reader (`crates/taggen-wasm`)

Replaces `frontend/src/lib/metadata/embed.ts` (419 lines) and `frontend/src/lib/metadata/exif.ts` (111 lines):

- **JPEG EXIF + Windows XP tags + Adobe XMP**:
  - Lossless APP1 segment parsing & replacement (`http://ns.adobe.com/xap/1.0/\0`).
  - Writes `Artist`, `ImageDescription`, `Software` (ASCII-safe for legacy compatibility), `XPTitle`, `XPComment`, `XPKeywords` (UTF-16LE, semicolon-separated), and XMP (`dc:title`, `dc:description`, `dc:subject`, `photoshop:Headline`).
  - EXIF reader for upload inspection (using `kamadak-exif` or lightweight targeted IFD parser).
- **PNG XMP `iTXt` chunk**:
  - Uses `crc32fast` for chunk CRC32 verification and idempotent replacement right after `IHDR`.
- **SVG metadata embedding**:
  - Structured XML handling with `quick-xml` instead of regex replacement (preserves namespaces and avoids malformed XML).
- **Single binary path**: Both Direct Import (`FileSystemFileHandle`) and ZIP Export consume the exact same WASM functions.

### Phase 4 — Strict Upload Security Validator (`crates/taggen-wasm`)

Replaces `frontend/src/lib/media/validation.ts` (285 lines):

- Calls `taggen-core` extension/double-extension/MIME checks.
- Binary magic-byte inspection for JPG, PNG, WebP, EPS (PostScript & DOS binary), AI (PDF & PostScript), MP4, MOV, and WebM.
- **Full DOM-less XML parser check for SVGs** using `quick-xml`:
  - Rejects `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, any `on*` event attribute, `javascript:`/`vbscript:` URIs, and `data:text/html` URIs — far harder to bypass with encoding/whitespace tricks than regexes.
  - Verifies well-formed XML with `<svg>` root element.

### Phase 5 — Export Engine: CSV + Streaming ZIP (`crates/taggen-wasm`)

Replaces `frontend/src/lib/export/csvExport.ts` (196 lines) and `frontend/src/lib/export/zipExport.ts` (148 lines):

- CSV generation directly from `taggen-core` (`csv` crate or zero-dependency RFC-4180 writer).
- ZIP archive assembly via `zip` crate (`Deflate`, no `JSZip` dependency in frontend), streaming per-file progress callbacks back to React and embedding metadata into matching JPEG/PNG/SVG entries in one pass.
- Removes `jszip` and `piexifjs` from `frontend/package.json` once Phase 3 + Phase 5 are complete.

### Phase 6 — Vector Preview Scanner (`crates/taggen-wasm`, optional)

Replaces the byte-scanning half of `frontend/src/lib/media/vector.ts` (468 lines):

- Fast binary scan for embedded JPEG, PNG, and DOS EPS TIFF previews inside `.eps`/`.ai` buffers (zero JS subarray allocations).
- Safe bounded PostScript token scanner for fallback SVG rendering before invoking Ghostscript WASM.
- Keep Ghostscript WASM (`gs.js` / `gs.wasm`) as-is for full PostScript and PDF-based `.ai` rasterization.

### Phase 7 — Backend Rust (`backend/src/routes/generator.rs`)

Move sensitive prompt, key, and model orchestration out of the browser (`promptBuilder.ts`, `keyRotation.ts`, `providerClient.ts`):

1. **`GET /api/generator/models?provider=Gemini`**
   - Moves Gemini live model discovery server-side with caching, using an allowlisted upstream host (`generativelanguage.googleapis.com`).
2. **`POST /api/generator/test-key`**
   - Moves `testApiKey()` server-side with strict provider allowlist (SSRF-safe), request timeouts, and normalized error messages.
3. **`POST /api/generator/prompt`** *(lightweight)* or **`POST /api/generator/generate`** *(full proxy)*:
   - Accepts only the already-downsampled JPEG/WebP base64 payload (never raw originals), keeps prompt engineering templates server-side in Rust, calls the selected upstream provider (`reqwest`), sanitizes the output via `taggen-core`, and consumes token quota atomically in the same request.
   - Upstream provider hosts to allowlist: `generativelanguage.googleapis.com`, `api.openai.com`, `openrouter.ai`, `api.mistral.ai`, `api.groq.com` (the five hosts the browser calls today).
   - Note: Keep Vercel serverless payload limits (4.5 MB body) and `maxDuration = 30` in mind; 1024px JPEG thumbnails are typically 80–300 KB so they fit comfortably.
   - API key storage remains optional/opt-in and encrypted at rest if persisted server-side.

---

## What Should Stay in TypeScript / React

These rely directly on browser APIs or thin UI state and gain little from moving into Rust:

- React UI screens & components (`frontend/src/screens/`, `frontend/src/components/`).
- Browser storage wrappers: IndexedDB (`lib/storage/index.ts`), OPFS (`lib/storage/opfs.ts`), `localStorage` cache (`lib/cache/browserCache.ts`).
- File System Access API folder picker & file handle writes (`showDirectoryPicker` / `createWritable` in `directImport.ts`, calling `taggen-wasm` for the actual byte embedding).
- `<video>` frame seeking (`lib/media/video.ts`) and `<canvas>` image decode/encode bridges (`createImageBitmap`, `canvas.toBlob`).
- Ghostscript WASM runtime (`lib/media/ghostscript.ts`).

---

## Verification & Rollback Strategy

1. **Unit & parity tests (`cargo test --workspace`)**:
   - Port existing smoke tests for CSV columns (A/B/C/D), JPEG EXIF + `XP*` + XMP idempotency, PNG `iTXt` CRC32, SVG escaping/validation, double-extension & spoofed magic bytes, and the unified delay tiers.
   - Compare Rust/WASM output byte-for-byte (or semantically) against the existing TS output on sample JPG, PNG, SVG, EPS, AI, and MP4 fixtures.
2. **Browser smoke test**:
   - Verify bundle size, lazy loading (`taggen_wasm.wasm` only loads when needed), and graceful fallback if WASM fails to instantiate.
   - Verify `npx --prefix frontend tsc -p frontend/tsconfig.json --noEmit` and `cargo build --release` succeed.
3. **Incremental rollback**:
   - Each phase ships behind a clean module interface; reverting any single phase simply switches the wrapper back to the TypeScript implementation without touching the database or other phases.
4. **Dependency cleanup (after Phases 3 & 5)**:
   - Remove `piexifjs`, `@types/piexifjs`, and `jszip` from `frontend/package.json` once WASM parity is verified.

---

## Recommended Order

1. **Phase 0 + Phase 1** (`Cargo.toml` workspace + `taggen-core` shared rules)
2. **Phase 3** (`embed.ts` + `exif.ts` → highest correctness & cross-tool value)
3. **Phase 4** (`validation.ts` → stronger SVG XSS/phishing protection via `quick-xml`)
4. **Phase 2** (`stockEngine.ts` + `png.ts` → biggest client CPU speedup)
5. **Phase 5** (`csvExport.ts` + `zipExport.ts` → removes `jszip` & `piexifjs` JS deps)
6. **Phase 7** (`backend/src/routes/generator.rs` → protects prompt IP, centralizes key checks & quota)
7. **Phase 6** (`vector.ts` binary scanner → optional final optimization)
