# Security Architecture — MyRental Marketplace

**Version:** 1.1.0

This document details the security controls implemented across the Express backend, Mongoose models, and React client to protect user credentials, sessions, bookings, uploads, and financial webhooks.

---

## 1. Password Security (`bcryptjs`)
- Plaintext passwords are **never** stored, logged, or returned in API responses.
- Registration (`authController.register`), password updates (`profileController.updatePassword`), and seed account generation (`server/db/seedData.ts`) hash passwords via `bcryptjs` using `config.bcryptSaltRounds` (default `12` in dev/prod; `8` in automated tests).
- `sanitizeUser()` strips `passwordHash` and `refreshTokenHashes` from every outgoing `UserDTO`.

---

## 2. JWT Authentication & Rotating HttpOnly Refresh Tokens
- **Access Tokens (`JWT_ACCESS_SECRET`, default `15m`):**
  - Signed with HS256 (`typ: 'access'`, `sub: userId`, `role`).
  - Kept strictly in JavaScript memory (`memoryAccessToken` in `src/api/client.ts`) — never persisted to `localStorage` or `sessionStorage`.
- **Refresh Tokens (`JWT_REFRESH_SECRET`, default `7d`):**
  - Signed with a separate secret (`typ: 'refresh'`, `sub: userId`, random UUID `jti`).
  - Delivered exclusively via `Set-Cookie: myrental_refresh_token=...; HttpOnly; SameSite=Lax; Path=/api/v1/auth` (plus `Secure` automatically when `NODE_ENV=production`).
  - Only the **SHA-256 hash** of each active refresh token is stored in `users.refreshTokenHashes` (bounded to the 10 most recent devices).
- **Single-Use Rotation & Reuse Detection:**
  - Every `POST /api/v1/auth/refresh` revokes the presented token hash and issues a brand-new refresh token.
  - If a previously rotated or unknown refresh token is replayed, the server assumes token theft, revokes **all** refresh sessions for that user (`revokeAllRefreshTokens`), clears the cookie, and returns `401`.
- **Cookie Endpoint CSRF Protection:**
  - `verifyCookieOrigin` (`server/middleware/auth.ts`) inspects `Origin` and `Referer` headers on `/auth/refresh` and `/auth/logout` against `config.corsAllowedOrigins`, blocking cross-site requests with `403`.
- **Password Change Revocation:**
  - Updating a password via `PUT /api/v1/profile/password` immediately invalidates all other device refresh tokens and rotates the current session.

---

## 3. Role-Based Access Control (RBAC) & Ownership Checks
- Middleware enforces both role membership (`requireRole(...)`) and granular permissions (`requirePermission(...)` backed by `shared/rbac.ts`) on every protected route.
- Controllers enforce resource-level authorization before reading or mutating records:
  - Listings: only `listing.ownerId === user.id || user.role === 'admin'` may edit, pause, or archive.
  - Bookings & Payments: only `renterId`, `ownerId`, or `admin` may inspect; only host/admin may accept, decline, or mark completed.
  - Conversations & Messages: only listed `participantIds` or `admin` may read/post messages.
  - Reviews: only the renter of a `completed` booking may submit a review (one per booking); only the listing owner/admin may reply.
  - Disputes: only `admin` or `moderator` may resolve cases; users only see their own cases.
  - Admin Operations (`/api/v1/admin/*`): router-wide `requireAuth` + `requireRole('admin')` gate protects user suspension, identity verification decisions, listing moderation, refund settlement, and audit log reads.
- **Account Suspension & Immediate Session Revocation:**
  - Suspending a user (`PATCH /api/v1/admin/users/:id/suspend`) immediately revokes all stored refresh tokens (`revokeAllRefreshTokens`) and marks `user.suspended = true`.
  - `requireAuth`, `login`, and `refresh` all reject suspended accounts with `403 Forbidden`, preventing both new logins and continued use of previously issued access tokens.
- **Immutable Admin Audit Trail (`admin_audit_logs`):**
  - Every admin mutation (user suspend/reactivate, verification approve/reject, listing moderate, payment refund, dispute resolution) writes a structured audit record containing `actorId`, `actorEmail`, `action`, `targetType`, `targetId`, `details`, `requestId`, and timestamp.

---

## 4. Input Validation, Mass-Assignment Prevention & NoSQL Injection Defense
- **Recursive NoSQL Sanitizer (`server/middleware/sanitize.ts`):**
  - Runs globally before route handlers on `req.body`, `req.query`, and `req.params`.
  - Strips any object key starting with `$`, containing `.` (Mongo operator paths), or matching prototype-pollution vectors (`__proto__`, `constructor`, `prototype`), and strips null bytes (`\0`).
- **Strict Zod Schemas (`server/validators/schemas.ts` + `server/middleware/validate.ts`):**
  - Every write route and paginated query route validates incoming payloads via Zod.
  - `validateRequest` replaces `req.body` with the Zod-parsed output, stripping unexpected fields so mass assignment (e.g., injecting `role: 'admin'` or `verificationStatus: 'verified'` during profile updates) is impossible.
- **Schema-Level Validation:**
  - Mongoose models (`server/models/*.ts`) duplicate critical constraints (required fields, enums, min/max bounds, category/subcategory validation, unique indexes) at the database layer.

---

## 5. HTTP Hardening, CORS Allowlist & Rate Limiting
- **Helmet (`server/app.ts`):** Sets secure HTTP headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options` configured safely for iframe preview, removes `X-Powered-By`, etc.).
- **Explicit Environment-Aware CORS Allowlist:** In `development`/`test`, `localhost:3000` and `127.0.0.1:3000` are automatically allowed alongside `APP_URL` and `CORS_ALLOWED_ORIGINS`. In `production`, localhost origins are **never** auto-allowed — only explicit `APP_URL` and `CORS_ALLOWED_ORIGINS` entries are permitted with `credentials: true`. Wildcards (`*`) are rejected; unauthorized origins receive `403`.
- **Environment-Aware Cookies:** Refresh cookies always set `HttpOnly`, `SameSite=Lax`, and `Path=/api/v1/auth`; in `production`, `Secure` and `Partitioned` attributes are automatically enabled.
- **Body Size Limits:** JSON and URL-encoded payloads are capped at `1mb` to defend against memory exhaustion.
- **Environment-Aware Tiered Rate Limiting (`server/middleware/rateLimit.ts`):**
  - General API (`/api/*`): `150` req / 15 min in production (`300` in dev, `10,000` in test).
  - Auth endpoints (`/login`, `/register`, `/refresh`, `/profile/password`): `15` req / 15 min in production (`30` in dev, `10,000` in test).
  - Payment & Webhook endpoints: `20` req / 15 min in production (`40` in dev, `10,000` in test).

---

## 6. File Upload Verification (`server/middleware/upload.ts`)
- Listing/document uploads (`POST /api/v1/listings/upload`) use Multer memory storage with a strict **5 MB** file size limit.
- **MIME Allowlist:** Only `image/jpeg`, `image/png`, `image/webp`, and `application/pdf` are accepted.
- **Binary Magic-Byte Verification:** `verifyUploadedFileSignatures` inspects the actual leading file bytes (`FF D8 FF` for JPEG, `89 50 4E 47 0D 0A 1A 0A` for PNG, `RIFF....WEBP` for WebP, `%PDF` for PDF) so renamed scripts or polyglot payloads disguised with fake MIME headers are rejected with `400`.

---

## 7. Cryptographic Webhook Integrity & Refund Safeguards (`server/utils/webhookSignature.ts`)
- Client-supplied payment statuses are never trusted for external gateway callbacks.
- `server/app.ts` captures the raw unparsed byte buffer (`req.rawBody`) inside `express.json({ verify })`.
- `POST /api/v1/payments/webhooks/:provider` verifies `X-Webhook-Signature` using `HMAC-SHA256` with `crypto.timingSafeEqual`, checks that the settled amount matches the server-side `booking.totalAmount`, and deduplicates `eventId` values inside `payment.webhookEvents`.
- Refunds cannot exceed the captured payment amount, reject duplicate settlement on already-refunded payments, and generate unique `refundRef` identifiers enforced by a sparse unique MongoDB index.

---

## 8. Error Handling, Request Correlation & Secret-Redacted Logging
- **Request Correlation (`server/middleware/requestContext.ts`):** Every HTTP request receives a UUID `X-Request-Id` (or propagates a safe inbound client header), echoed on responses and attached to every Winston log entry and Admin Audit record.
- **Centralized Error Context (`server/middleware/errorHandler.ts`):** All async route handlers are wrapped in `asyncHandler()`. Error logs record `{ requestId, userId, userRole, method, route, statusCode }`; in `production`, `500` responses return a generic message plus `requestId` without leaking stack traces or database internals.
- **Recursive Log Redaction (`server/config/logger.ts`):** Sensitive keys (`password`, `passwordHash`, `mpin`, `cardNumber`, `cardCvc`, `token`, `accessToken`, `refreshToken`, `authorization`, `cookie`, `smtpPass`, `cnicNumber`) are recursively replaced with `[REDACTED]` before writing JSON logs.
- **Process Resilience (`server.ts`):** Global `unhandledRejection` and `uncaughtException` handlers log fatal crashes cleanly and trigger graceful shutdown with a 10-second failsafe timer.
- **Notification Provider Secrets:** SMTP credentials (`SMTP_USER`, `SMTP_PASS`) and SMS provider keys live exclusively in server-side environment variables and are never exposed to the React client.

---

## 9. Database Integrity Constraints
- `User`: unique `email`, sparse unique `cnicNumber`.
- `Booking`: compound sparse unique `{ renterId, idempotencyKey }` (prevents cross-user key collisions and duplicate checkouts), plus compound index `{ status, paymentStatus, expiresAt }` for unpaid booking cleanup.
- `Payment`: unique `transactionRef`, sparse unique `refundRef`.
- `Review`: unique `bookingId` (one review per completed booking).
- `Verification`: compound unique `{ userId, step }`.
