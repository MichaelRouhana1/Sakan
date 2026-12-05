# Studently Backend Security & Production Deployment Guide

> **CRITICAL PRODUCTION REQUIREMENT — READ FIRST**
>
> The live production server **MUST** run with:
> ```env
> NODE_ENV=production
> ADMIN_OPEN_IN_DEV=false
> ```
> (or `ADMIN_OPEN_IN_DEV` completely unset).
>
> **Why:** In local development (`NODE_ENV=development` + `ADMIN_OPEN_IN_DEV=true`), `/admin` and `/api/admin/*` allow signed-out access from loopback (`127.0.0.1` / `::1`). If a live server were ever mistakenly booted with `NODE_ENV=development` and `ADMIN_OPEN_IN_DEV=true` behind a local reverse proxy (nginx/Caddy on `127.0.0.1`) without `TRUST_PROXY` set, every external request arriving through the proxy could appear to come from `127.0.0.1` and open `/admin` to everyone.
>
> As a fail-safe, the backend **refuses to start** if `NODE_ENV=production` and `ADMIN_OPEN_IN_DEV=true`, ignores `ADMIN_OPEN_IN_DEV` completely in production, and logs a `[SECURITY WARNING]` at startup if `TRUST_PROXY` is unset in production.

---

## 1. Production Admin Setup (Prevent Getting Locked Out)

In production (and for any non-loopback request), **every `/api/admin/*` route** requires staff authorization, and the frontend production build (`!__DEV__`) **never** queries `/api/admin/access`. Configure **at least one** staff identity before launching so admins are not locked out:

1. **Option A — Environment allowlist (`ADMIN_CLERK_IDS`):**
   - Find each staff member's **production** Clerk user ID (`user_...`) in the production Clerk Dashboard (dev Clerk user IDs do **not** match production).
   - Set `ADMIN_CLERK_IDS=user_prod_id_1,user_prod_id_2` in production `backend/.env`.
2. **Option B — Clerk `publicMetadata` flag:**
   - In the production Clerk Dashboard → **Users** → select staff user → **Metadata** → **Public metadata** (never `unsafeMetadata`), set:
     ```json
     { "studentlyAdmin": true }
     ```
3. **Option C — Automation / Ops API key (`x-admin-key`, backend scripts only):**
   - Generate a 32+ character random key (e.g. `openssl rand -hex 32`) and set `ADMIN_API_KEY`.
   - Placeholder values (`change-me-admin-key`) and keys shorter than 24 characters are rejected in production. Note that the web `/admin` UI uses Clerk sign-in (Options A/B via server-computed `GET /api/users/me -> isAdmin`), not `x-admin-key`.

---

## 2. Environment Variables Reference (New & Changed Security Settings)

Never commit real secrets. Only placeholder templates belong in `backend/.env.example` and `frontend/.env.example`.

| Variable | Local Dev Value | Required Production Value | Notes |
|---|---|---|---|
| `NODE_ENV` | `development` | `production` | Enables HSTS, strict CORS, error-log sanitization, production Clerk/Whish checks, and disables dev auth/open admin. |
| `ADMIN_OPEN_IN_DEV` | `true` | `false` *(or unset)* | **Forbidden in production** — server refuses to start if `true` when `NODE_ENV=production`. |
| `ADMIN_CLERK_IDS` | Dev `user_...` IDs | Production staff `user_...` IDs (comma-separated) | Grants staff admin access alongside `publicMetadata.studentlyAdmin = true`. |
| `ADMIN_API_KEY` | `change-me-admin-key` | 32+ char random secret | Constant-time compared (`timingSafeEqual`). Placeholders / `< 24` chars rejected in production. |
| `CORS_ORIGINS` | *(unset; localhost & LAN auto-allowed in dev)* | `https://studently.app,https://www.studently.app` | Comma-separated allowed browser origins. Wildcard `*` is never sent. Native Expo apps (no `Origin` header) are always allowed. |
| `FRONTEND_PUBLIC_URL` | `http://localhost:8081` | `https://studently.app` | Added to CORS allowlist and used for Whish redirects. |
| `PUBLIC_BASE_URL` | `http://192.168.x.x:3001` | `https://api.studently.app` | Canonical origin for uploaded photo URLs; avoids falling back to request `Host`. |
| `TRUST_PROXY` | *(unset locally)* | `1` *(exact proxy hop count behind nginx/Caddy)* | Required in production so Express rate limits and loopback checks use the real client IP. Never set `true`. Server logs a startup warning if unset in production. |
| `CLERK_SECRET_KEY` | `sk_test_...` | `sk_live_...` | Server refuses to boot in production without a valid Clerk secret key. |
| `WHISH_MODE` | `auto` (resolves to `mock`) | `live` *(or `auto` with `WHISH_CHANNEL` + `WHISH_SECRET`)* | `WHISH_MODE=mock` is forbidden in production (server refuses to boot). |

---

## 3. Clerk Dashboard Manual Checklist (Before Production Launch)

Verify these in your **Production** Clerk Dashboard:
1. **Configure → Attack Protection:**
   - Enable **Account Lockout** on repeated failed sign-in / OTP attempts (recommended: `5–10` max attempts, `15–60 min` lockout).
   - Confirm email / SMS verification code attempt limits and short expiry are enabled.
   - Enable **Bot Sign-Up Protection** (Cloudflare Turnstile / Clerk bot detection).
2. **Passwords:**
   - Align password minimum length (`8+` chars) so the localhost-only dev helper `POST /api/auth/dev-set-password` (unmounted outside `NODE_ENV=development`) is never needed.
3. **Metadata:**
   - Never rely on `unsafeMetadata` for roles or permissions. Only `publicMetadata.studentlyAdmin === true` or `ADMIN_CLERK_IDS` grants admin access.
4. **Client SDK Keys (`frontend/.env` / EAS Secrets):**
   - `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`: restrict to Android package `com.studently.app` + release SHA-1 in Google Cloud Console.
   - `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` (`pk.eyJ...`): restrict to production web origins & mobile bundle IDs in Mapbox Dashboard.

---

## 4. Scanning Production Uploads for Non-Image Files (Read-Only)

`POST /api/listings/photos` enforces binary magic-byte inspection (JPEG, PNG, WebP, HEIC/HEIF), blocks HTML/SVG/script polyglots, enforces an `8 MB` per-file / `15` files-per-request limit, generates random UUID filenames, and serves `/uploads` with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`.

To audit **already-stored** files in production without deleting anything, run from `backend/` on the server:

```bash
node --import dotenv/config --import tsx --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import { detectImageFormatFromFile, UPLOADS_ROOT } from "./src/modules/listings/photos.storage.ts";

function walk(dir) {
  let out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    out = out.concat(e.isDirectory() ? walk(p) : [p]);
  }
  return out;
}

const files = walk(UPLOADS_ROOT);
const bad = [];
for (const f of files) {
  if (!(await detectImageFormatFromFile(f))) bad.push(path.relative(UPLOADS_ROOT, f));
}
console.log({ uploadsRoot: UPLOADS_ROOT, total: files.length, failedCount: bad.length, failed: bad });
'
```

Inspect any listed files manually before removing them.

---

## 5. Automated Security Regression Tests

```bash
# Offline unit tests (magic bytes, strict schemas, http(s) URLs, maintenanceGuard traversal,
# production ADMIN_OPEN_IN_DEV refusal, TRUST_PROXY + X-Forwarded-For loopback enforcement)
npm --prefix backend run test:security

# Live localhost suite (dev-open localhost + non-loopback TRUST_PROXY/XFF 401/403 across all 28 admin routes,
# production boot refusal, IDOR & owner draft preview, mass assignment, 7MB JPEG & HEIC uploads + magic-byte
# rejections, native app no-Origin CORS, SQLi parameterization, 50-burst rate limits — auto-cleans test data)
npm --prefix backend run security:check
```
