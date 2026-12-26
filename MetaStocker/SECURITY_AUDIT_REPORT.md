# Security Audit Report: MetaStocker (TagGen)

**Target:** MetaStocker / TagGen full-stack application
**Audited:** Source + Rust backend (Axum) + TypeScript/React frontend
**Date:** 2026-11-25

> Scope: This report lists vulnerabilities and security defects found during inspection. No fixes were applied.

---

## 1. Remote Code Execution / Command Injection — NOT FOUND

### 1.1 Ghostscript / grid.ts / vector.ts
**Location:** `src/lib/media/ghostscript.ts`, `src/lib/media/grid.ts`, `src/lib/media/vector.ts`
**Finding:** NONE

The Ghostscript integration is Emscripten WASM (`gs.js` + `gs.wasm`) loaded in the browser via dynamic `import()`. There is no Node.js `child_process` `exec()`/`execFile()`/`spawn()` and no shell command concatenation anywhere in `src/lib/media/`. The vector rendering runs entirely in the user's browser.

**Conclusion:** No command-injection surface in the media pipeline as delivered. (Confirmed: zero matches for `execFile|exec\(|spawn|shell-escape|shell_quote|eval\(|child_process` across `src/lib/media/*.ts`.)

---

## 2. Insecure Cryptographic Storage — CRITICAL

### 2.1 API Keys and Secrets FOUND in Version Control
**Location:** `.env.local`, `.env.vercel`
**Severity:** CRITICAL
**CWE:** CWE-312 (Cleartext Storage of Sensitive Information), CWE-808

The following secrets were found in committed environment files:

- `SUPABASE_SERVICE_ROLE_KEY` — Full service-role access to Supabase Database + Storage, bypasses RLS
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Anonymous key (should be client-safe but is exposed in VCS)
- `ADMIN_PASSWORD` = `Sarowar@@123` — Admin login credential
- `ADMIN_USERNAME` = `Admin` — Admin username
- `JWT_SECRET` / `AUTH_SECRET` / `NEXTAUTH_SECRET` — Full JWT signing keys
- `GOOGLE_CLIENT_SECRET` — Google OAuth client secret
- `DATABASE_URL` — Full PostgreSQL connection string with password

**Impact:**
- Complete compromise of the backend and database.
- An attacker with the service-role key can read/modify **all** data, bypass Row Level Security, and delete records.
- Admin credentials allow full administrative access.
- JWT secrets allow forgery of authentication tokens for any user.

**Fix:**
- Remove all secrets from the repository and environment files.
- Use a secrets manager (e.g., Vercel's secret management, AWS Secrets Manager, HashiCorp Vault).
- Rotate all exposed secrets immediately (JWT secret, Google client secret, admin password, Supabase service role key).

---

## 3. Broken Access Control — CRITICAL

### 3.1 Admin Login Bypasses with Only `ADMIN_PASSWORD` (No User Lookup)
**Location:** `api/_src/handlers/admin.rs`
**Severity:** CRITICAL
**CWE:** CWE-287 (Improper Authentication)

`admin_login()` first looks up the admin by `username` in the `admins` table. If not found there, it falls back to comparing the provided password against the environment variable `ADMIN_PASSWORD`. Crucially, **any username** is accepted as long as the password matches the env var.

**Example:**
```http
POST /api/admin/login
{
  "username": "attacker",
  "password": "Sarowar@@123"
}
```
→ Returns a valid admin JWT.

**Impact:**
- Full administrative access to the application.
- Complete user account management, data exfiltration, payment approval, tier manipulation.

**Fix:**
- Only accept the admin username stored in the `admins` table (with `ADMIN_PASSWORD` as a secondary, clearly documented fallback).
- Enforce rate limiting on `/api/admin/login`.
- Use bcrypt for the env-var password as well.

---

### 3.2 Authentication Check Has a Logic Bypass in `require_admin()`
**Location:** `api/_src/handlers/admin.rs`
**Severity:** HIGH
**CWE:** CWE-287 (Improper Authentication)

`require_admin()` checks `claims.tier == "admin"` first. The JWT issued at login has `tier: "admin"`, which is correct. However, the tier is stored in the JWT itself, which is forgeable (see finding 5.1). If an attacker can forge a JWT (they can, because `JWT_SECRET` is in the repo), they can set `tier: "admin"` and gain admin access.

**Impact:**
- Admin role is derived from a client-forgeable JWT claim rather than server-side DB state.

**Fix:**
- Store role/server-side in the DB, not in the JWT.
- Validate admin status against the DB, not the JWT claim.

---

## 4. Sensitive Data Exposure — HIGH

### 4.1 Provider API Keys Returned / Stored in Cleartext
**Location:** `api/_src/handlers/keys.rs` (`/api/keys`), `api/_src/handlers/user.rs` (`/api/user/api-keys`)
**Severity:** HIGH
**CWE:** CWE-200 (Exposure of Sensitive Information to an Unauthorized Actor), CWE-312

- `/api/keys` (`list_keys`) returns `masked_key` for all configured keys. The mask shows the first 4 and last 4 characters, but a key with ≤8 characters would be fully revealed. The `/api/keys` endpoint has no authentication requirement.
- `/api/user/api-keys` saves and returns user-supplied API keys. The `save_api_key` endpoint accepts `provider`, `key`, and `gmail` directly from the client. The key is stored **in cleartext** in the database.
- Payment confirmation screenshots (`/api/user/payment-screenshot`) store sensitive transaction images uploaded by users and upload them to public Supabase Storage.

**Impact:**
- Anyone who can reach the API (or read the DB) can extract or read API keys.
- Payment screenshots containing bank/payment details may be publicly accessible.

**Fix:**
- Hash or encrypt API keys at rest.
- Require authentication (admin only) for `/api/keys`.
- Use a proper secrets management solution.
- Configure Supabase Storage bucket RLS/policy to restrict public access; use signed URLs with short expiry.

---

## 5. Authentication Bypass / Token Forgery — CRITICAL

### 5.1 JWT Secret Stored in Repository
**Location:** `.env.local`, `.env.vercel`, `api/_src/handlers/auth.rs`
**Severity:** CRITICAL
**CWE:** CWE-321 (Use of Hard-coded Cryptographic Key)

The JWT secret is hardcoded in the repository:
```
JWT_SECRET="k8X2mP9vL3nQ7wR4tY6uI1oA5sD8fG0hJ2kL5mN9pB3cV7xZ4qE6rT1yU8iW2oP"
```
And `get_jwt_secret()` falls back to `DEFAULT_JWT_SECRET` if no env var is set:
```
const DEFAULT_JWT_SECRET: &str = "taggen-jwt-secret-replace-in-production";
```

**Impact:**
- An attacker with the JWT secret can forge valid JWTs for **any** user, including admins (by setting `"tier": "admin"`).
- Impossible to detect (no audit trail).
- All password reset tokens, session tokens, and API keys are vulnerable.

**Fix:**
- Rotate the secret immediately.
- Never hardcode secrets.
- Verify JWT claims server-side; don't trust the `tier` claim.

---

### 5.2 Client-Side Session Tampering
**Location:** `src/lib/auth/session.ts`
**Severity:** HIGH
**CWE:** CWE-807 (Reliance on Untrusted Inputs in a Security Decision)

`useSession()` and `getSession()` rely on a memory cache first. The session token is stored in `localStorage` (`taggen_auth_session`) and a cookie. The client-side code accepts a token from `localStorage`/`cookie` without server-side verification in certain code paths.

**Impact:**
- A malicious user could tamper with the session token or restore a session from a previous state.
- If the token is compromised (via XSS), the attacker gains full session access.

**Fix:**
- Always verify tokens server-side via `/api/auth/me` or similar.
- Implement short-lived tokens with secure HttpOnly, Secure, SameSite cookies.
- Implement proper CSRF protection.

---

## 6. Cross-Site Scripting (XSS) — HIGH

### 6.1 Reflected XSS in `GoogleCallbackPage.tsx`
**Location:** `src/screens/GoogleCallbackPage.tsx`
**Severity:** HIGH
**CWE:** CWE-79 (Improper Neutralization of Input During Web Page Generation)

The page reads tokens/parameters from `window.location.hash`, `window.location.search`, and stores them in `localStorage`/`cookie` without sanitization. If an attacker can craft a URL with a malicious payload in the redirect URI (e.g., a Google OAuth redirect from a malicious site), the callback page will read it and render it or store it without sanitization.

**Specific risk:** The `access_token` from the hash is used in a fetch to Google's userinfo endpoint, then stored. If the page reflects the hash in any rendered output, XSS is possible.

**Fix:**
- Sanitize all URL parameters before using or storing them.
- Use `URLSearchParams` parsing with validation.
- Implement a Content Security Policy (CSP).

---

### 6.2 DOM XSS in Admin Components (via `profile.image`)
**Location:** `src/screens/admin/AdminUserProfilePage.tsx`
**Severity:** MEDIUM
**CWE:** CWE-79

The admin profile page renders `profile.image` directly as an `<img>` `src`:
```tsx
<img src={profile.image} alt={displayName} />
```
If `profile.image` comes from user-submitted data and is not validated, an attacker could inject a data URI or `javascript:` URL.

**Fix:**
- Validate that `profile.image` is a valid URL with a safe protocol (http/https).
- Use a proper URL sanitizer (e.g., `DOMPurify`).

---

## 7. Access to Sensitive Data by Non-Admin Users — HIGH

### 7.1 `/api/user/profile` and `/api/admin/users/details` Information Leakage
**Location:** `api/_src/handlers/user.rs`, `api/_src/handlers/admin.rs`
**Severity:** HIGH
**CWE:** CWE-200

- `/api/user/profile` returns the user's email, tier, and creation date without any filtering or rate limiting.
- `/api/admin/users/details` returns extensive profile data (email, phone, address, IP, device ID, payment history, usage stats) to anyone who can authenticate.
- If an attacker can guess or brute-force a user ID, they can enumerate user data.

**Impact:**
- Account enumeration and personal data exposure.
- Users' payment history and usage data exposed.

**Fix:**
- Require proper authentication and authorization on all endpoints.
- Implement rate limiting on detail endpoints.
- Only return the minimal necessary data to the requesting principal (least privilege).

---

## 8. Insecure Direct Object Reference (IDOR) — HIGH

### 8.1 User ID Enumeration and Admin Access
**Location:** `api/_src/handlers/admin.rs` (`get_user`, `delete_user_by_id`)
**Severity:** HIGH
**CWE:** CWE-639 (Authorization Bypass Through User-Controlled Key)

The admin endpoints allow look-up by `user_id` parameter:
```http
GET /api/admin/users/details?user_id=<any_id>
DELETE /api/admin/users/<user_id>
```
There is no ownership check; any authenticated admin (or anyone who can forge admin) can view or delete any user's data. The `get_user` endpoint even allows a query parameter `user_id` to override the claims' `sub`.

**Impact:**
- Complete user data exposure for any user in the system.
- Arbitrary deletion of user accounts.

**Fix:**
- Enforce object-level authorization: check that the requesting principal owns the requested object, or is an admin with explicit scope.
- Add audit logging for sensitive operations.

---

## 9. Privilege Escalation — HIGH

### 9.1 User Token Quota Cultivation / Tier Manipulation
**Location:** `api/_src/handlers/user.rs`
**Severity:** MEDIUM
**CWE:** CWE-269 (Improper Privilege Management)

`get_token_quota()` returns a signed JWT quota claim to the client, signed with the same JWT secret. The `consume_token_quota` endpoint relies on the client-provided `token_jwt` header, which is verified using the same weak secret that is in the repository. An attacker can forge a quota JWT that claims unlimited usage, or forge a full admin JWT.

**Impact:**
- Quota enforcement can be bypassed by a forged token.
- Tier claims in JWTs can be escalated if the secret is known.

**Fix:**
- Store quota server-side in the database, not in a client-signable JWT.
- Use a simple atomic counter with DB-level constraint.
- Rotate the JWT secret.

---

## 10. Insecure Configuration / Misconfiguration — MEDIUM

### 10.1 CORS / Proxy Misconfiguration
**Location:** `vercel.json`, `api/main.rs`, `next.config.mjs`
**Severity:** MEDIUM
**CWE:** CWE-693 (Protection Mechanism Failure)

The `vercel.json` is configured to nullify the `@vercel;` import, which changes how static assets are resolved. The backend routing is configured for zero-CORS between frontend and `/api/*`. However, the backend is also accessible directly at the API endpoint. If the Vercel edge config does not strictly restrict origins, or if the backend has direct access (e.g., AWS Lambda), an attacker could still reach the API.

**Fix:**
- Ensure the Vercel `redirects` that nullify `@vercel;` are intentional, and verify that the API is not directly reachable from the public internet without proper origin restrictions.
- Use a strict `allow-origin` and `allow-headers` CORS configuration on the backend.

---

### 10.2 Supabase Config Exposure
**Location:** `src/lib/supabase.ts`
**Severity:** MEDIUM
**CWE:** CWE-200

The Supabase client is configured with:
- `supabaseUrl` (public) and `supabaseAnonKey` (public). This is correct for the anonymous client.
- However, `SUPABASE_SERVICE_ROLE_KEY` is also committed to `.env.local` and `.env.vercel`. This key **bypasses RLS** and grants full database access.

**Fix:**
- Never commit the service role key. Use the anon key in the browser and server-side only.
- Rotate the service role key now.

---

## 11. Session / API Key Persistence — MEDIUM

### 11.1 API Keys Stored in Cleartext
**Location:** `api/_src/handlers/user.rs` (`save_api_key`, `get_api_keys`)
**Severity:** MEDIUM
**CWE:** CWE-312 (Cleartext Storage of Sensitive Information)

User-supplied API keys are stored in the `api_keys` table in cleartext:
```sql
INSERT INTO api_keys (id, user_id, provider, key, gmail, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
```
The `key` column is `TEXT NOT NULL`.

**Impact:**
- Anyone with DB access can read all API keys.
- If the DB is backed up (e.g., Supabase snapshots), keys are exposed in backups.

**Fix:**
- Hash API keys with a strong, salted hash (bcrypt/Argon2) at rest, or encrypt them.
- Store only a hash that can be used for verification (e.g., HMAC of the key), and support re-hashing on use.

---

## 12. Data Integrity — LOW/MEDIUM

### 12.1 Client-Side Token Quota Manipulation
**Location:** `src/lib/generator/tokenQuota.ts`
**Severity:** LOW
**CWE:** CWE-345 (Insufficient Verification of Data Authenticity)

The client-side `tokenQuota` implementation reads the quota JWT from `localStorage` and `cookie` and trusts it. Since the JWT secret is in the repo, an attacker can forge a quota JWT with `limit` at 0 or negative values to bypass generation.

**Fix:**
- Verify the token's signature against a server-side copy of the secret.
- Use server-side quota enforcement.

---

## 13. Information Leakage via Error Messages — LOW

### 13.1 Database Credentials in Error Responses
**Location:** `api/_src/handlers/auth.rs`, `api/_src/handlers/admin.rs`
**Severity:** LOW
**CWE:** CWE-209 (Generation of Error Message Containing Sensitive Information)

Several error paths return `db error: {e}` or stack traces directly to the client. If a database is unreachable, the error message includes connection details.

**Fix:**
- Log detailed errors server-side.
- Return generic error messages to the client.

---

## 14. Open Redirect / OAuth Misconfiguration — MEDIUM

### 14.1 Google Callback Redirect URI Construction
**Location:** `api/_src/handlers/auth.rs` (`google_callback`)
**Severity:** MEDIUM
**CWE:** CWE-601 (URL Redirection to Untrusted Site)

The redirect URI is constructed from the incoming request's host and proto:
```rust
let host = if raw_host.starts_with("127.0.0.1:") {
    "localhost:3000"
} else {
    raw_host
};
let scheme = if let Some(p) = proto { p } else if host.contains("localhost") || host.contains("127.0.0.1") { "http" } else { "https" };
let redirect_uri = format!("{}://{}/api/auth/callback/google", scheme, host);
```
An attacker who can control the `host` header (or `x-forwarded-host`) could redirect the user back to a malicious site.

**Fix:**
- Use a hardcoded, trusted redirect URI (e.g., from env var).
- Validate the `x-forwarded-host` against a strict allow-list.

---

## 15. CSRF / XSS in Admin Session Handling — MEDIUM

### 15.1 Admin Session Cookie Absence of Secure/HttpOnly Flags
**Location:** `src/lib/auth/adminSession.ts`
**Severity:** MEDIUM
**CWE:** CWE-1004 (Sensitive Cookie Without 'HttpOnly' Flag)

Admin session is stored in both `localStorage` and a cookie. The cookie does **not** set `HttpOnly`, `Secure`, or `SameSite=Strict`. This allows an attacker to:
- Read the admin session via XSS (if `HttpOnly` is not set).
- Perform CSRF attacks (if `SameSite` is not set).

**Fix:**
- Set `HttpOnly`, `Secure`, `SameSite=Strict` on the admin session cookie.
- Use a secure token-only approach for admin sessions.
- Implement CSRF tokens for admin mutations.

---

## 16. File Upload / Storage — MEDIUM

### 16.1 Unrestricted File Upload in Generator
**Location:** `src/screens/GeneratorPage.tsx`
**Severity:** LOW/MEDIUM
**CWE:** CWE-434 (Unrestricted Upload of File with Dangerous Type)

The file input accepts `image/*, video/*, .eps, .ai, .svg, application/postscript, application/illustrator` with no server-side validation of file content. Malicious SVGs with embedded scripts could lead to XSS if rendered without sanitization.

**Fix:**
- Validate file content server-side.
- Sanitize SVGs before rendering.
- Implement file size limits and content-type validation.

---

## 17. Dead Code / Misleading Routes — LOW

### 17.1 `api/_src/handlers/generator.rs` Unused Vision Routes
**Location:** `api/_src/handlers/generator.rs`
**Severity:** LOW
**CWE:** CWE-563 (Unused Variable / Dead Code)

The `generate_with_ai` route (with key-rotation pool dispatch) is defined but **not registered** in the router (`pub fn router()` only registers `/generate` and `/generate/ai` — the non-AI path). The AI vision endpoint is dead code, so its key-rotation pool is effectively unused. Additionally, the file contains an `#![allow(...)]` pragma that suppresses warnings on code with potential issues.

**Impact:**
- Certificate of coverage gap: security-related feature is not accessible, masking dead-code risk.
- Compiler warnings are suppressed, hiding future defects.

**Fix:**
- Either wire `generate_with_ai` into the router (with proper key rotation and error handling) or remove it and clean up the `#![allow(...)]` pragma.

---

## Summary Table

| # | Vulnerability | Severity | CWE | Location |
|---|--------------|----------|-----|----------|
| 2 | Secrets in VCS (supabase service key, jwt secret, admin password, google secret, db url) | CRITICAL | CWE-312, CWE-808 | `.env.local`, `.env.vercel` |
| 3.1 | Admin login bypass with only password | CRITICAL | CWE-287 | `api/_src/handlers/admin.rs` |
| 3.2 | Admin role check by JWT claim, not DB | HIGH | CWE-287 | `api/_src/handlers/admin.rs` |
| 4.1 | Provider API keys cleartext in DB + `/api/keys` returns keys | HIGH | CWE-200, CWE-312 | `api/_src/handlers/keys.rs`, `user.rs` |
| 4.2 | Payment screenshots publicly stored | MEDIUM | CWE-200 | `src/lib/storage/supabase-storage.ts` |
| 5.1 | JWT secret in repo | CRITICAL | CWE-321 | `.env.local`, `api/_src/...` |
| 5.2 | Client-side session tampering | HIGH | CWE-807 | `src/lib/auth/session.ts` |
| 6.1 | Reflected XSS in GoogleCallbackPage | HIGH | CWE-79 | `src/screens/GoogleCallbackPage.tsx` |
| 6.2 | DOM XSS via profile.image | MEDIUM | CWE-79 | `src/screens/admin/AdminUserProfilePage.tsx` |
| 7 | User profile & admin details exposure | HIGH | CWE-200 | `api/_src/handlers/user.rs`, `admin.rs` |
| 8 | IDOR / user_id enumeration | HIGH | CWE-639 | `api/_src/handlers/admin.rs` |
| 9 | Quota cultivation via JWT forgery | MEDIUM | CWE-269 | `api/_src/handlers/user.rs` |
| 10.1 | CORS / proxy misconfiguration | MEDIUM | CWE-693 | `vercel.json`, `api/main.rs` |
| 10.2 | Supabase service role key in VCS | MEDIUM | CWE-200 | `src/lib/supabase.ts` |
| 11.1 | API keys stored cleartext | MEDIUM | CWE-312 | `api/_src/handlers/user.rs` |
| 12 | Client-side quota JWT trust | LOW | CWE-345 | `src/lib/generator/tokenQuota.ts` |
| 13 | Error messages leak DB details | LOW | CWE-209 | `api/_src/handlers/*.rs` |
| 14 | OAuth redirect URI constructed from request headers | MEDIUM | CWE-601 | `api/_src/handlers/auth.rs` |
| 15.1 | Admin cookie lacks HttpOnly/Secure/SameSite | MEDIUM | CWE-1004 | `src/lib/auth/adminSession.ts` |
| 16 | Unrestricted file upload in generator | LOW/MEDIUM | CWE-434 | `src/screens/GeneratorPage.tsx` |
| 17 | Dead code / misleading routes | LOW | CWE-563 | `api/_src/handlers/generator.rs` |

---

## Recommended Immediate Actions (Priority Order)

1. **Rotate all secrets immediately** — JWT secret, Google client secret, admin password, Supabase service role key.
2. **Remove secrets from version control** — delete `.env.local`, `.env.vercel`, add to `.gitignore`, and use a proper secrets manager.
3. **Fix the admin login bypass** — require the admin username to exist in the DB; enforce rate limiting on `/api/admin/login`.
4. **Fix admin role enforcement** — store role in DB, not JWT; validate admin status server-side.
5. **Fix the `/api/keys` endpoint** — require admin auth; mask/hash keys; restrict access.
6. **Fix IDOR** — add object-level authorization checks to `/api/admin/users/details` and `delete_user_by_id`.
7. **Fix the JWT secret** — store role in DB, not JWT; verify JWT claims server-side; rotate the secret.
8. **Sanitize all URL parameters** in `GoogleCallbackPage.tsx`.
9. **Sanitize `profile.image`** (AdminUserProfilePage) — validate URL protocols.
10. **Configure Supabase RLS** and restrict payment screenshot bucket public access.
11. **Fix admin session cookie** — set `HttpOnly`, `Secure`, `SameSite=Strict`.
12. **Fix API key storage** — hash/encrypt at rest; never store plaintext keys.
13. **Fix OAuth redirect URI** — use a hardcoded, trusted redirect URI from env var; validate `x-forwarded-host`.
14. **Unregister or wire up** the dead AI vision route in `generator.rs`; remove the `#![allow(...)]` pragma.
15. **Add rate limiting** to sensitive endpoints (login, admin detail, admin delete).

---

*Generated by security audit. No fixes were applied in this review.*
