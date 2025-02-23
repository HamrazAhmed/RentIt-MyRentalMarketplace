# Technical Requirements Document (TRD) — MyRental Marketplace

**Version:** 1.0.0  
**Architecture:** TypeScript Full-Stack MERN (MongoDB / Mongoose, Express 4, React 19, Node.js, Vite 8)

---

## 1. Technology Stack & Selection Rationale

### 1.1 Frontend
| Technology | Version | Why It Was Chosen |
|---|---|---|
| **React** | `^19.0.1` | Component-driven SPA architecture with hooks (`useState`, `useEffect`, `useMemo`, `useRef`, `useContext`) replacing legacy multi-page vanilla HTML/JS DOM manipulation. |
| **TypeScript** | `^7.0.2` | End-to-end compile-time type safety shared directly between backend DTOs and frontend views via `/shared/types.ts`. |
| **React Router** | `^7.18.7` | Client-side routing across 20+ marketplace views, protected workspace pages, and URL-synced search filters (`useSearchParams`). |
| **Tailwind CSS** | `^4.3.3` | Utility-first styling preserving the refined light-theme marketplace aesthetic (`#FF385C` brand accent, warm neutral surfaces, consistent spacing, and RTL support). |
| **Vite** | `^8.3.0` | Fast ES module dev server (mounted as Express middleware via `vite.middlewares` in dev) and optimized production bundling (`dist/`). |
| **Lucide React** | `^0.546.0` | Crisp, tree-shakeable icon set across navigation, filters, trust badges, and checkout UI. |

### 1.2 Backend
| Technology | Version | Why It Was Chosen |
|---|---|---|
| **Node.js + Express** | `^4.21.2` | Mature, predictable HTTP routing and middleware pipeline with single-port serving of both `/api/v1/*` and the React SPA. |
| **MongoDB + Mongoose** | `^9.13.1` | Document schema modeling well suited for heterogeneous multi-category listings (custom `specifications`, nested `location`, embedded `verificationSteps` and `updates`), with schema-level validation and compound indexes. |
| **Zod** | `^4.6.7` | Declarative, type-safe runtime validation for `req.body`, `req.query`, and environment variables (`server/config/env.ts`), preventing mass assignment by replacing `req.body` with strictly parsed output. |
| **bcryptjs** | `^3.0.3` | Industry-standard adaptive password hashing (default 12 salt rounds in dev/prod, 8 in test for fast CI). |
| **jsonwebtoken** | `^9.0.3` | Stateless short-lived JWT access tokens (`15m`) paired with database-tracked, rotating HttpOnly refresh tokens (`7d`). |
| **Helmet + CORS + express-rate-limit** | `^8.x` | Hardened HTTP response headers, explicit origin allowlist (never `*`), and tiered brute-force/payment rate limiting. |
| **Multer** | `^2.5.0` | Memory-buffered multipart uploads with strict 5 MB size limits and downstream binary magic-byte verification. |
| **Winston + Morgan** | `^3.19` / `^1.12` | Structured JSON application logging (with automatic secret redaction) plus HTTP access request logging. |
| **node:test + Supertest** | Built-in / `^7.3` | Zero-bloat native test runner covering shared business logic (`shared/logic.test.ts`) and full HTTP integration tests (`server/tests/api.test.ts`). |

---

## 2. Non-Functional Requirements

### 2.1 Security Requirements
- **Zero Plaintext Secrets:** Passwords hashed with `bcrypt` (`BCRYPT_SALT_ROUNDS`, default `12`); refresh tokens stored exclusively as SHA-256 hashes in `users.refreshTokenHashes` (never raw JWTs).
- **Token Hygiene:** Access JWTs (`15m`) kept strictly in JavaScript memory (`src/api/client.ts`), never `localStorage` or `sessionStorage`. Refresh JWTs (`7d`) stored exclusively in `HttpOnly`, `SameSite=Lax` cookies scoped to `/api/v1/auth` with single-use rotation and reuse-triggered session revocation.
- **Input & Query Safety:** Recursive NoSQL operator stripping (`server/middleware/sanitize.ts`) removes `$` keys and prototype-pollution vectors before Zod validation.
- **RBAC Enforcement:** Every protected route applies `requireAuth` + `requireRole(...)` (and `requirePermission(...)` where applicable), plus controller-level ownership checks (`ownerId === user.id || user.role === 'admin'`).
- **Production Fail-Fast:** `server/config/env.ts` refuses to boot in `NODE_ENV=production` if `MONGODB_URI`, `JWT_ACCESS_SECRET` (min 32 chars), or `JWT_REFRESH_SECRET` (min 32 chars, distinct from access secret) are missing or placeholders.
- **Error Masking:** Centralized `errorHandler` never leaks stack traces or raw internal errors in production; returns a uniform `{ success: false, data: null, message, error }` JSON envelope.

### 2.2 Performance & Scalability
- **Paginated Queries:** `GET /api/v1/listings` enforces bounded pagination (`limit` clamped between `1` and `50`, default `12`; frontend Search requests `6` per page in grid/list or `24` on map).
- **Database Indexes:** Mongoose schemas define targeted single and compound indexes on hot query paths (`{ status: 1, category: 1, deletedAt: 1 }`, `{ 'location.city': 1, status: 1 }`, `{ listingId: 1, status: 1, startDate: 1, endDate: 1 }`, `{ idempotencyKey: 1, renterId: 1 }`, `{ participantIds: 1, lastMessageAt: -1 }`).
- **Concurrency Safety:** `server/utils/bookingLock.ts` combines an in-process per-listing async mutex queue with a MongoDB session transaction (automatically degrading gracefully on standalone non-replica-set MongoDB instances) to prevent double-booking race conditions.
- **Connection Resilience:** `server/config/db.ts` implements exponential backoff connection retries (up to 5 attempts) and clean `SIGINT`/`SIGTERM` graceful shutdown hooks.

### 2.3 Developer Experience & Dual-Mode Persistence
- **Seamless Dev Fallback:** When `MONGODB_URI` is unset in `development` or `test`, the repository layer (`server/db/store.ts`) transparently uses a deterministic, pre-seeded in-memory store (`server/db/seedData.ts`) so the entire full-stack application and test suite run immediately with zero external setup.
- **Live MongoDB Activation:** Setting a valid `MONGODB_URI` switches every repository (`userRepo`, `listingRepo`, `bookingRepo`, `paymentRepo`, `reviewRepo`, `conversationRepo`, `emergencyRepo`, `disputeRepo`, `adRepo`) directly to Mongoose models, with auto-seeding on empty collections or manual seeding via `npm run seed` / `npm run seed -- --reset`.

---

## 3. Third-Party Integrations & Configuration

### 3.1 MongoDB Atlas / Local MongoDB
- Configured via `MONGODB_URI` in `.env`.
- Recommended production setup: MongoDB Replica Set (e.g., Atlas M0/M10+) to enable native multi-document ACID transactions inside `withListingBookingLock`.

### 3.2 Payment Gateways & Signed Webhooks
MyRental supports four checkout methods and a unified webhook receiver at `POST /api/v1/payments/webhooks/:provider` (`jazzcash`, `easypaisa`, `card`):

| Gateway | Env Var | Signature Header | Notes |
|---|---|---|---|
| **JazzCash** | `JAZZCASH_WEBHOOK_SECRET` | `X-Webhook-Signature` | HMAC-SHA256 hex digest of raw JSON request body (`req.rawBody`). |
| **Easypaisa** | `EASYPAISA_WEBHOOK_SECRET` | `X-Webhook-Signature` | HMAC-SHA256 hex digest of raw JSON request body (`req.rawBody`). |
| **Card (Visa/MC)** | `CARD_WEBHOOK_SECRET` | `X-Webhook-Signature` | HMAC-SHA256 hex digest of raw JSON request body (`req.rawBody`). |
| **IBFT Bank Transfer** | N/A | N/A | Manual escrow IBAN transfer verified via reference code (`IBFT-XXXXXX`). |

**Important:** Signature verification uses `crypto.timingSafeEqual` against the raw unparsed byte buffer captured in `express.json({ verify })` inside `server/app.ts`.

### 3.3 Environment Variables Reference
All environment variables are parsed and validated at startup by `server/config/env.ts` and documented 1:1 in `/.env.example`:
- `NODE_ENV` (`development` | `test` | `production`)
- `PORT` (default `3000`)
- `APP_URL` (public origin added automatically to CORS allowlist)
- `CORS_ALLOWED_ORIGINS` (comma-separated trusted origins; `*` is ignored/blocked)
- `MONGODB_URI` (required in production)
- `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL` (default `15m`)
- `JWT_REFRESH_SECRET`, `JWT_REFRESH_TTL` (default `7d`)
- `BCRYPT_SALT_ROUNDS` (default `12`, range `8..14`)
- `JAZZCASH_WEBHOOK_SECRET`, `EASYPAISA_WEBHOOK_SECRET`, `CARD_WEBHOOK_SECRET`
- `LOG_LEVEL` (`error` | `warn` | `info` | `http` | `debug`)
