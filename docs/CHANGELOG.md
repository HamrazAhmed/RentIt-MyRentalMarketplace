# Changelog — MyRental Marketplace

All notable milestones across the conversion, backend production hardening, consolidation, and pre-export marketplace readiness pass are documented below.

---

## [1.2.0] — Dispute Photo Evidence & Indexed MongoDB Search/Availability

### 1. Dispute Photo Evidence & Follow-Up Responses
- Extended `DisputeSchema`, `DisputeDTO`, `POST /api/v1/disputes`, and added `POST /api/v1/disputes/:id/respond` to support image-only evidence uploads (JPG/PNG/WebP, max 5 files per upload, max 10 total per dispute, 5MB per file) with binary magic-byte validation (`verifyUploadedFileSignatures`) and optional captions/text updates.
- Persisted validated evidence images under `uploads/disputes/<uuid>.<ext>` (gitignored) and served them through HMAC-SHA256 signed URLs (`GET /api/v1/disputes/evidence/:filename`) with `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'`, and path-traversal guards.
- Updated `DisputesPage.tsx` with evidence upload pickers, thumbnails, follow-up response drawer, and lightbox viewer, and updated `AdminConsole.tsx` Disputes tab so administrators inspect every attached photo directly in the resolution view.

### 2. Indexed MongoDB Search, Filtering & Availability Discovery
- Rewrote `listingRepo.listPaginated()` in `server/db/store.ts` so all filters (`category`, `subcategory`, `city`, `minPrice`/`maxPrice`, `instantBooking`, `featured`, `q`, `ownerId`, and `startDate`/`endDate` availability exclusion via `BookingModel.distinct`), sorting, counting (`countDocuments`), and pagination (`.skip().limit()`) execute directly in MongoDB without loading the full collection into Node memory.
- Added compound indexes on `ListingModel` and `{ status: 1, startDate: 1, endDate: 1, listingId: 1 }` on `BookingModel`.
- Added `startDate`/`endDate` availability date inputs to `SearchPage.tsx` synced with URL query params and `GET /api/v1/listings`.

---

## [1.1.0] — Pre-Export Production Readiness & Marketplace Operations Pass

### 1. Notifications (Email/SMS Provider Abstraction + In-App Feed)
- Added `/server/services/notificationService.ts` with swappable `EmailTransportProvider` (`NodemailerSmtpProvider` via `EMAIL_PROVIDER=smtp` + `SMTP_*` env vars, with `ConsoleEmailProvider` & in-memory outbox fallback) and `SmsTransportProvider`.
- Persisted in-app notifications via `NotificationModel` and mounted `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, and `PATCH /api/v1/notifications/read-all`.
- Wired notifications into booking created/confirmed/declined/cancelled/completed/expired, payment success/failure/refund, new chat message, dispute opened/resolved, and identity verification approved/rejected.
- Added live Notifications Bell dropdown with unread count badge in `Header.tsx`.

### 2. Real Admin Operations & Immutable Audit Trail
- Added `/server/controllers/adminController.ts`, `/server/routes/adminRoutes.ts`, and `AdminAuditLogModel` (`admin_audit_logs` collection) recording actor, action, target, details, `requestId`, and timestamp on every admin mutation.
- Implemented `GET /api/v1/admin/overview`, `GET /api/v1/admin/audit-logs`, `PATCH /api/v1/admin/users/:id/suspend` (revokes refresh tokens and blocks login/API with `403`), `PATCH /api/v1/admin/users/:id/verification`, `PATCH /api/v1/admin/listings/:id/moderate`, `POST /api/v1/admin/payments/:id/refund`, and `POST /api/v1/admin/bookings/expire-stale`.
- Built the 7-tab `<AdminConsole />` (`src/components/AdminConsole.tsx`) rendered for administrators on `/dashboard` and `/admin`.

### 3. Booking Lifecycle Edge Cases (Cancellation Rules, Refunds & Unpaid Expiry)
- Added pure `calculateCancellationRefund()` in `shared/pricing.ts` implementing 5 deterministic tiers (`unpaid_release`, `host_cancelled_full`, `flexible_48h_full` >=48h 100%, `moderate_24h_partial` 24–48h 50% subtotal + 100% deposit, `late_deposit_only` <24h deposit only).
- Added cancellation preview modal with optional reason in `MyBookingsPage.tsx`, refund status tracking (`refund_pending`, `partially_refunded`, `refunded`) across `Booking` and `Payment` models, and admin refund settlement flow.
- Added automatic unpaid/payment-failed booking expiry (`expiresAt` TTL, default 30 min via `BOOKING_PAYMENT_TTL_MINUTES`), periodic background sweep in `server.ts`, and on-read sweeps in booking/listing controllers so failed checkouts never orphan dates.

### 4. Legal & Trust Pages
- Built real, app-accurate legal and support pages in `src/pages/LegalPages.tsx`: Terms of Service (`/terms`), Privacy Policy (`/privacy`), Refund & Cancellation Policy (`/refund-policy`), and Contact & Support (`/contact`, backed by `POST /api/v1/support/contact`).
- Linked all legal and support pages from `Footer.tsx`.

### 5. Production Readiness (Containers, CI, Health DB Probe & Env-Aware Security)
- Added multi-stage non-root `Dockerfile`, `.dockerignore`, `docker-compose.yml` (App + MongoDB 7 with healthcheck), and GitHub Actions CI (`.github/workflows/ci.yml` running lint, tests, and build).
- Upgraded `/api/v1/health` and `/api/v1/health/ready` to execute live `mongoose.connection.db.admin().ping()` checks (returning `503` when MongoDB is degraded).
- Made CORS origins, rate limits (`prod` vs `dev` vs `test`), and refresh cookie attributes (`Secure` + `Partitioned` in prod) explicitly environment-aware.

### 6. Observability & Error Context
- Added `/server/middleware/requestContext.ts` to assign/propagate `X-Request-Id` on every request and response.
- Upgraded `errorHandler.ts` and `logger.ts` to emit structured context (`requestId`, `userId`, `userRole`, `method`, `route`, `statusCode`), recursively redact secrets/PII, and added process-level `unhandledRejection` & `uncaughtException` handlers in `server.ts`.

### 7. Data Integrity & Idempotent Seeding
- Upgraded `/server/db/seed.ts` to idempotent `$setOnInsert` upserts by natural key across all 12 collections so repeated runs never create duplicates.
- Tightened Mongoose unique constraints and indexes: sparse unique `cnicNumber` on `User`, compound sparse unique `{ renterId, idempotencyKey }` + expiry sweep index on `Booking`, sparse unique `refundRef` on `Payment`, compound unique `{ userId, step }` on `Verification`, and removed duplicate index definitions.

### 8. Accessibility & RTL Responsiveness
- Added `#main-content` skip link, global `:focus-visible` keyboard rings, Escape-key modal dismissal, accessible `aria-label` controls, and converted physical CSS classes (`left-*`, `right-*`, `pl-*`, `text-left/right`) and directional icons (`rtl:rotate-180`) to logical RTL-safe properties across the UI.

---

## [1.0.0] — Final Consolidation & Documentation Release

### Fixed & Completed (End-to-End Audit)
- **Listing Detail Contract (`GET /api/v1/listings/:id`):** Added `bookedRanges` (alongside `bookedDates`) and computed `ownerStats` (`totalListings`, `responseRate`, `responseTime`) to match `ListingDetailPage.tsx` and prevent runtime errors.
- **Owner Listings Route Alias (`GET /api/v1/listings/owner/me`):** Mounted `/owner/me` alongside `/mine` before `/:id` so both endpoints resolve cleanly.
- **Booking Role Query Compatibility (`GET /api/v1/bookings`):** Accepted both `?view=owner` and `?role=owner` query parameters; updated `MyBookingsPage.tsx` to query `?view=${tab}`.
- **One-Click Renter → Host Activation (`POST /api/v1/auth/enable-hosting`):** Added dedicated endpoint that upgrades `renter` accounts to `dual_role` (`activeRole: 'owner'`) and issues a fresh access JWT; wired into `AuthContext.enableHosting()`, `CreateListingPage`, `DashboardPage`, and `MyListingsPage`.
- **Accurate City Geocoding on New Listings:** `listingsController.createListing` now resolves `province`, `lat`, and `lng` from `PAKISTAN_CITIES` instead of defaulting every new listing to Lahore coordinates.
- **Idempotent Booking Checkout:** `BookingPage.tsx` now generates a stable per-attempt UUID `Idempotency-Key` header on `POST /api/v1/bookings`.
- **Server-Backed Search Pagination:** Wired `page`, `limit`, `meta.total`, and `meta.totalPages` with Previous / Page Number / Next controls in `SearchPage.tsx`.
- **Password Rotation Token Sync:** `ProfilePage.tsx` now syncs form state with `user` updates and stores the rotated `accessToken` returned by `PUT /api/v1/profile/password`.
- **Complete UI State Coverage:** Added loading skeletons, explicit error banners with Retry actions, and empty states across `HomePage`, `SearchPage`, `CategoryPage`, `ListingDetailPage`, `BookingPage`, `PaymentPage`, `DashboardPage`, `MyListingsPage`, `MyBookingsPage`, `MessagesPage`, `EmergencyContactsPage`, and `DisputesPage`.
- **CLI Seeding & npm Scripts:** Added `/server/db/seed.ts` (`npm run seed` and `npm run seed -- --reset`) and `npm test` in `package.json`; synchronized `.env.example` 1:1 with `server/config/env.ts`.
- **Expanded Test Suite:** Grew automated test coverage to **18 passing tests** (5 pure domain unit tests + 13 Supertest HTTP integration tests covering security, auth rotation, RBAC, booking concurrency, signed webhooks, and connected flows).
- **Documentation Suite (`/docs`):** Authored `PRD.md`, `TRD.md`, `SYSTEM_DESIGN.md`, `FLOW.md`, `API_REFERENCE.md`, `SECURITY.md`, `CHANGELOG.md`, and `README.md`.

---

## [0.2.0] — Production Backend Hardening

### Added & Hardened
- Restructured Express backend into modular `/server/config`, `/server/models`, `/server/routes`, `/server/controllers`, `/server/middleware`, `/server/validators`, `/server/utils`, and `/server/tests`.
- Added Zod-validated environment configuration (`server/config/env.ts`) with production fail-fast checks.
- Implemented centralized Mongoose connection with exponential retry & graceful shutdown (`server/config/db.ts`) and 10 indexed schemas with timestamps and soft-delete (`Listing`, `Dispute`).
- Upgraded authentication to `bcryptjs` password hashing + short-lived JWT access tokens + rotating `HttpOnly` refresh cookies with SHA-256 hash tracking and replay revocation.
- Added Helmet security headers, explicit CORS origin allowlist, tiered rate limiters, recursive NoSQL injection sanitizer, Zod request validation, and Multer + binary magic-byte upload verification.
- Added per-listing booking mutex + optional MongoDB session transaction (`server/utils/bookingLock.ts`) and timing-safe HMAC-SHA256 payment webhook verification (`server/utils/webhookSignature.ts`).
- Added Winston structured logging with secret redaction and Morgan HTTP access logging.
- Standardized all `/api/v1` responses to `{ success, data, message, error, meta? }`.

---

## [0.1.0] — Initial Vanilla HTML/CSS/JS to MERN Conversion

### Migrated
- Converted the multi-page vanilla HTML, CSS, and JavaScript rental marketplace into a React 19 + TypeScript + Tailwind CSS v4 SPA backed by Node.js, Express, and Mongoose.
- Preserved all 8 rental categories, strict subcategory validation, English/Urdu RTL switching, search grid/list/map views, 4-step listing wizard, booking calculator, Pakistani payment methods (JazzCash, Easypaisa, Cards, IBFT), direct messaging, 5-step identity verification, Free/Premium tiers, emergency contacts, and dispute resolution.
