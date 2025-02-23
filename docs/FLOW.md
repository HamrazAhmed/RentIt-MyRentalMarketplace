# User & System Flows — MyRental Marketplace

**Version:** 1.0.0

This document walks step-by-step through the primary end-to-end user journeys and the security-critical Authentication, Booking, and Payment flows.

---

## 1. End-to-End Marketplace Journey

### 1.1 Signup → Verification → Enable Hosting → Create Listing
1. **Registration (`/register`):**
   - User fills out name, email, phone, password (min 8 chars), role (`renter`, `owner`, or `dual_role`), account tier (`free` or `paid`), and city.
   - `POST /api/v1/auth/register` validates via `registerSchema`, checks duplicate email (`409 Conflict`), hashes the password with `bcrypt`, stores the user, issues a `15m` access JWT in the response body, and sets a `7d` refresh JWT in an `HttpOnly` cookie (`myrental_refresh_token`).
2. **Identity Verification (`/verification`):**
   - User completes up to 5 progressive trust steps (`email`, `phone`, `idCard` with `XXXXX-XXXXXXX-X` CNIC format validation, `biometric`, `face`) via `POST /api/v1/auth/verify-step`.
   - Once all 5 steps are `true`, the backend transitions `verificationStatus` to `'verified'`, unlocking the Verified badge across listings, messages, and reviews.
3. **One-Click Host Activation (for Renter-Only Users):**
   - If a `renter`-only user visits `/create-listing`, `/my-listings`, or `/dashboard` and clicks **Activate Host Mode**, the frontend calls `POST /api/v1/auth/enable-hosting`.
   - The backend upgrades `user.role` from `'renter'` to `'dual_role'`, sets `activeRole: 'owner'`, and returns a **fresh access JWT** containing the updated role so host-protected routes immediately succeed without re-logging in.
4. **Publish Listing (`/create-listing`):**
   - Host completes the 4-step wizard (Category/Subcategory → Details & Location → Pricing & Policies → Review & Publish).
   - `POST /api/v1/listings` enforces `requireRole('owner', 'dual_role', 'admin')` + `requirePermission('createListing')`, validates the category/subcategory pair via `validateCategorySubcategory`, resolves exact `{ province, lat, lng }` coordinates from `PAKISTAN_CITIES`, sets listing expiration (`30 days` for Premium, `48 hours` for Free), and returns `201 Created`.

### 1.2 Discovery → Listing Detail → Booking → Escrow Payment → Completion → Verified Review
1. **Search & Map Exploration (`/search`):**
   - Renter filters by keyword, city, category, subcategory, price range, instant booking, and sort order with server-backed pagination (`GET /api/v1/listings?page=1&limit=6&...`).
2. **Listing Detail (`/listing/:id`):**
   - `GET /api/v1/listings/:id` increments views and returns `{ listing, reviews, bookedRanges, ownerStats }`.
   - The sticky booking card checks `bookedRanges` locally using `hasDateOverlap` and computes live pricing via `calculateBookingPrice` (unit subtotal + 5% platform escrow fee + refundable deposit).
   - Renter can optionally click **Message Host** (`POST /api/v1/conversations`) to ask questions before booking.
3. **Booking Confirmation (`/booking/:listingId`):**
   - Renter reviews schedule, guest count, and optional host notes and submits `POST /api/v1/bookings` with an `Idempotency-Key` header.
   - Instant-booking listings start as `status: 'confirmed'`; approval-required listings start as `status: 'pending'`.
4. **Escrow Checkout (`/payment/:bookingId`):**
   - Renter selects JazzCash, Easypaisa, Visa/Mastercard, or IBFT Bank Transfer and submits `POST /api/v1/payments/process`.
   - Backend validates method-specific inputs (Pakistani mobile format, Luhn check, expiry, IBFT ref), records the `Payment` document with a unique `transactionRef`, and updates `booking.paymentStatus = 'completed'` (and `booking.status = 'confirmed'` if pending).
5. **Host Handover & Completion (`/my-bookings` → Host Requests tab):**
   - Host views incoming requests via `GET /api/v1/bookings?view=owner`, accepts/declines `pending` requests, and marks `confirmed` bookings as `completed` after handover (`PATCH /api/v1/bookings/:id/status`).
6. **Verified Review & Host Reply (`/my-bookings` → `/listing/:id`):**
   - Once `status === 'completed'` and `hasReview === false`, the renter submits a 1–5 star rating and comment via `POST /api/v1/reviews`.
   - Backend enforces booking ownership, completion status, and one-review-per-booking uniqueness, recalculates the listing's average `rating` and `reviewCount`, and allows the host to post a reply (`POST /api/v1/reviews/:id/respond`).

---

## 2. Authentication & Session Lifecycle Flow

```mermaid
sequenceDiagram
    participant B as Browser (React)
    participant API as Express Auth API
    participant DB as User Repository

    B->>API: POST /api/v1/auth/login { email, password }
    API->>DB: findByEmail(email)
    API->>API: bcrypt.compare(password, passwordHash)
    API->>API: signAccessToken (15m) + signRefreshToken (7d, random jti)
    API->>DB: addRefreshTokenHash(userId, sha256(refresh))
    API-->>B: 200 { accessToken, user } + Set-Cookie: myrental_refresh_token (HttpOnly, SameSite=Lax)
    Note over B: Access token stored in JS memory only (never localStorage)

    Note over B,API: Later: Access token expires or page reloads (memory cleared)
    B->>API: GET /api/v1/bookings (401 Unauthorized)
    B->>API: POST /api/v1/auth/refresh (Cookie sent automatically + Origin verified)
    API->>API: verifyRefreshToken(cookie)
    API->>DB: hasRefreshTokenHash(userId, sha256(cookie))

    alt Valid Stored Hash
        API->>DB: revokeRefreshTokenHash(oldHash)
        API->>DB: addRefreshTokenHash(newHash)
        API-->>B: 200 { accessToken, user } + Set-Cookie: rotated refresh token
        B->>API: Retry GET /api/v1/bookings with new Bearer token -> 200 OK
    else Reused / Revoked Refresh Token Detected
        API->>DB: revokeAllRefreshTokens(userId)
        API-->>B: 401 Session revoked + Clear-Cookie
    end

    Note over B,API: Logout or Password Change
    B->>API: POST /api/v1/auth/logout (or PUT /api/v1/profile/password)
    API->>DB: revokeRefreshTokenHash (logout) / revokeAllRefreshTokens (password change)
    API-->>B: Clear-Cookie (logout) or fresh rotated session (password change)
```

### Key Auth Invariants
1. **Access Token Storage:** Held exclusively in `memoryAccessToken` inside `src/api/client.ts`. XSS cannot read the refresh token because it is `HttpOnly`.
2. **Concurrent 401 Deduplication:** `src/api/client.ts` shares a single `inflightRefresh` promise so parallel API calls expiring simultaneously trigger only **one** `/auth/refresh` rotation instead of triggering false reuse-detection!
3. **CSRF Mitigation on Cookie Endpoints:** `/api/v1/auth/refresh` and `/api/v1/auth/logout` verify request `Origin` / `Referer` against `config.corsAllowedOrigins` via `verifyCookieOrigin`.
4. **Password Change Revocation:** `PUT /api/v1/profile/password` revokes all existing refresh tokens for the user, rotates into a fresh session for the active browser, and returns a new `accessToken` which `ProfilePage.tsx` immediately stores via `setAuthToken`.

---

## 3. Atomic Booking & Signed Payment Webhook Flow

### 3.1 Idempotent & Conflict-Free Booking Creation
```mermaid
sequenceDiagram
    participant C as Client (BookingPage)
    participant API as POST /api/v1/bookings
    participant LOCK as withListingBookingLock(listingId)
    participant DB as Booking Repository

    C->>API: POST { listingId, startDate, endDate, guests } + Header: Idempotency-Key
    API->>DB: findByIdempotencyKey(key, renterId)
    alt Existing Booking Found (Replay)
        API-->>C: 200 OK { booking, idempotentReplay: true }
    else New Request
        API->>LOCK: Acquire per-listing mutex (+ start MongoDB transaction if Replica Set)
        LOCK->>DB: Re-check idempotencyKey inside lock
        LOCK->>DB: Fetch pending/confirmed bookings for listingId
        LOCK->>LOCK: hasDateOverlap(startDate, endDate, existing)
        alt Overlap Detected
            LOCK-->>API: Throw AppError 409 Conflict
            API-->>C: 409 Conflict
        else Available
            LOCK->>DB: bookingRepo.create(payload, session)
            LOCK-->>API: Commit & release lock
            API-->>C: 201 Created { booking }
        end
    end
```

### 3.2 Payment Gateway Webhook Verification
1. Gateway sends `POST /api/v1/payments/webhooks/:provider` (`jazzcash`, `easypaisa`, or `card`) with header `X-Webhook-Signature: <hex HMAC-SHA256>`.
2. Express `verify` hook in `server/app.ts` preserves the exact `req.rawBody` bytes before JSON parsing.
3. `verifyWebhookSignature(provider, req.rawBody, signatureHeader)` computes `HMAC-SHA256(providerSecret, rawBody)` and compares digests using `crypto.timingSafeEqual`. Invalid/missing signatures immediately return `401 Unauthorized`.
4. Zod validates `{ eventId, transactionRef, bookingId, status, amount, gatewayMessage }`.
5. Controller checks the booking's authoritative `booking.totalAmount` on the server — if `Math.abs(payload.amount - booking.totalAmount) > 0.01`, the request is rejected with `400 Bad Request` (preventing amount tampering).
6. Controller checks `payment.webhookEvents.includes(payload.eventId)`:
   - If already processed, returns `200 OK { duplicateEvent: true }` without mutating state.
   - Otherwise updates `Payment.status`, appends `eventId`, and syncs `Booking.paymentStatus` (`completed` / `refunded` / `failed`) and `Booking.status` (`confirmed` when a `pending` booking is paid).
