# System Design Document — MyRental Marketplace

**Version:** 1.0.0

---

## 1. High-Level Architecture

MyRental runs as a unified single-port full-stack TypeScript application (`PORT=3000`):
- In **development**, `server.ts` creates the Express API server (`server/app.ts`) and mounts Vite's dev middleware (`vite.middlewares`) to serve the React SPA.
- In **production**, `npm run build` compiles the React client into `/dist`, and `server.ts` serves `/dist` statically alongside `/api/v1/*`.

```mermaid
flowchart TB
    subgraph Client ["React 19 SPA (Browser / Vite)"]
        UI["Pages & Components<br/>(Home, Search, PDP, Booking, Payment, Dashboard, Inbox, Disputes)"]
        CTX["Contexts<br/>(AuthContext, I18nContext, ToastContext)"]
        API["src/api/client.ts<br/>In-Memory Access Token + Auto Refresh Retry"]
        UI --> CTX --> API
    end

    subgraph Express ["Express 4 Server (server.ts + server/app.ts)"]
        MW["Security & Observability Pipeline<br/>Helmet · CORS Allowlist · Morgan · CookieParser<br/>JSON/RawBody Capture (1MB) · NoSQL Sanitizer · Rate Limiters"]
        V1["/api/v1 Router (server/routes/*)"]
        AUTH["Auth & RBAC Middleware<br/>requireAuth · requireRole · requirePermission"]
        VAL["Zod Validator + Multer Magic-Byte Upload Check"]
        CTRL["Thin Controllers (server/controllers/*)"]
        LOCK["withListingBookingLock<br/>Per-Listing Mutex + MongoDB Session"]
        ERR["Centralized Error Handler & Envelope Formatter"]

        MW --> V1 --> AUTH --> VAL --> CTRL
        CTRL --> LOCK
        CTRL --> ERR
    end

    subgraph Data ["Persistence Abstraction (server/db/store.ts)"]
        REPO["Repository Layer<br/>(userRepo, listingRepo, bookingRepo, paymentRepo,<br/>reviewRepo, conversationRepo, emergencyRepo, disputeRepo, adRepo)"]
        MONGO[("MongoDB via Mongoose 9<br/>10 Indexed Collections")]
        MEM[("Seeded In-Memory Store<br/>Dev/Test Fallback")]
        REPO -->|MONGODB_URI active| MONGO
        REPO -->|Dev/Test without URI| MEM
    end

    subgraph Shared ["Shared Domain Logic (/shared)"]
        SH["types.ts · categories.ts · pricing.ts · rbac.ts"]
    end

    API <-->|HTTPS JSON + HttpOnly Cookie| MW
    CTRL --> REPO
    UI -.-> SH
    CTRL -.-> SH
```

---

## 2. Folder Structure Explained

```text
/
├── server.ts                  # Single entry point: connects DB, mounts Vite (dev) or dist/ (prod), graceful shutdown
├── index.html                 # HTML entry shell & meta tags
├── vite.config.ts             # Vite + React + Tailwind v4 configuration
├── tsconfig.json              # Strict TypeScript config
├── package.json               # Scripts: dev, start, build, test, seed, lint, clean
├── .env.example               # Complete environment variable template
├── README.md                  # Quickstart pointer to /docs/README.md
│
├── shared/                    # Isomorphic pure domain modules (imported by both frontend & backend)
│   ├── types.ts               # All DTO interfaces & domain union types
│   ├── categories.ts          # 8 categories, validated subcategories, 8 Pakistan cities with lat/lng
│   ├── pricing.ts             # Duration calculation, 5% service fee, deposit, overlap check, Luhn/mobile validators
│   ├── rbac.ts                # Role permissions, role-switching rules, tier listing duration helpers
│   └── logic.test.ts          # Unit tests for shared pure domain logic
│
├── server/                    # Backend Express + Mongoose application
│   ├── app.ts                 # Express app factory (security headers, CORS, body parsing, routes, error handlers)
│   ├── config/
│   │   ├── env.ts             # Zod-validated environment configuration with production fail-fast
│   │   ├── db.ts              # Centralized Mongoose connection with exponential retry & graceful disconnect
│   │   └── logger.ts          # Winston structured logger (with secret redaction) + Morgan HTTP stream
│   ├── middleware/
│   │   ├── auth.ts            # Bearer JWT verification, RBAC role/permission guards, cookie CSRF origin check
│   │   ├── errorHandler.ts    # AppError class, asyncHandler wrapper, 404 handler, production-safe error serializer
│   │   ├── rateLimit.ts       # Tiered rate limiters (general API, strict auth brute-force, payment/webhooks)
│   │   ├── sanitize.ts        # Recursive NoSQL injection ($ operator) & prototype pollution sanitizer
│   │   ├── upload.ts          # Multer memory upload (5MB max) + binary magic-byte file signature verification
│   │   └── validate.ts        # Reusable Zod middleware validating req.body, req.query, and req.params
│   ├── validators/
│   │   └── schemas.ts         # All Zod schemas (auth, profile, listings, bookings, payments, webhooks, social)
│   ├── models/                # Mongoose 9 schemas with validation, timestamps, soft-delete, and indexes
│   │   ├── User.ts
│   │   ├── Listing.ts
│   │   ├── Booking.ts
│   │   ├── Payment.ts
│   │   ├── Review.ts
│   │   ├── Conversation.ts    # Exports ConversationModel & MessageModel
│   │   ├── TrustAndPlatform.ts # Exports EmergencyContactModel, DisputeModel, AdModel
│   │   └── index.ts
│   ├── controllers/           # Business logic controllers (thin route layer)
│   │   ├── authController.ts
│   │   ├── profileController.ts
│   │   ├── listingsController.ts
│   │   ├── bookingsController.ts
│   │   ├── paymentsController.ts
│   │   └── socialController.ts
│   ├── routes/                # Thin Express routers mounted under /api/v1
│   │   ├── v1.ts
│   │   ├── authRoutes.ts
│   │   ├── profileRoutes.ts
│   │   ├── listingRoutes.ts
│   │   ├── bookingRoutes.ts
│   │   ├── paymentRoutes.ts
│   │   └── socialRoutes.ts
│   ├── db/
│   │   ├── seedData.ts        # Deterministic seed accounts, 9 multi-category listings, bookings, reviews, chats
│   │   ├── store.ts           # Dual-mode Mongoose / in-memory repository layer
│   │   └── seed.ts            # Standalone CLI script (`npm run seed` / `npm run seed -- --reset`)
│   ├── utils/
│   │   ├── bookingLock.ts     # Per-listing mutex + optional MongoDB transaction wrapper
│   │   ├── response.ts        # Standardized `{ success, data, message, error, meta? }` response helper
│   │   ├── tokens.ts          # Access/Refresh JWT signing, SHA-256 hashing, HttpOnly cookie helpers
│   │   └── webhookSignature.ts # Timing-safe HMAC-SHA256 webhook verification
│   └── tests/
│       └── api.test.ts        # End-to-end Supertest integration suite (13 API tests + 5 unit tests = 18 total)
│
├── src/                       # Frontend React 19 SPA
│   ├── main.tsx               # App mount
│   ├── App.tsx                # Router, providers, persistent layout shell
│   ├── index.css              # Tailwind v4 entry + editorial typography tokens
│   ├── api/client.ts          # Fetch wrapper (in-memory JWT, envelope unwrap, automatic 401 refresh retry)
│   ├── context/               # AuthContext, I18nContext (EN/UR + RTL), ToastContext (toast + confirm modal)
│   ├── components/            # Header, Footer, ListingCard, AdBanner
│   ├── pages/                 # 19 route screens (Home, Search, Category, PDP, Booking, Payment, Dashboard, etc.)
│   └── assets/images/         # Curated high-resolution rental listing photography
│
└── docs/                      # Complete project documentation suite
```

---

## 3. Database Schema & Entity Relationships

All 10 Mongoose collections use string IDs (`_id: String`) so seed IDs (`usr-owner-1`, `lst-1`, `bkg-1001`) and generated UUID/hex IDs stay consistent across MongoDB and in-memory test runs. Every collection has `timestamps: true` (`createdAt`, `updatedAt`).

```mermaid
erDiagram
    USER ||--o{ LISTING : "owns (ownerId)"
    USER ||--o{ BOOKING : "rents (renterId)"
    USER ||--o{ BOOKING : "hosts (ownerId)"
    LISTING ||--o{ BOOKING : "reserved by (listingId)"
    BOOKING ||--o| PAYMENT : "settled by (bookingId)"
    BOOKING ||--o| REVIEW : "reviewed via (bookingId)"
    LISTING ||--o{ REVIEW : "receives (listingId)"
    USER ||--o{ REVIEW : "authors (reviewerId)"
    USER }o--o{ CONVERSATION : "participates (participantIds)"
    LISTING ||--o{ CONVERSATION : "contextualizes (listingId)"
    CONVERSATION ||--o{ MESSAGE : "contains (conversationId)"
    USER ||--o{ EMERGENCY_CONTACT : "saves (userId)"
    USER ||--o{ DISPUTE : "files (reporterId)"
    BOOKING ||--o{ DISPUTE : "disputed in (bookingId)"
```

### Collection Summary & Key Indexes

| Collection / Model | Soft Delete | Key Fields | Indexes |
|---|---|---|---|
| **User** (`User.ts`) | No | `email` (unique), `passwordHash`, `role`, `activeRole`, `accountType`, `verificationStatus`, `verificationSteps`, `cnicNumber`, `subscription`, `refreshTokenHashes[]` | `email` (unique), `role`, `verificationStatus`, `accountType`, `city` |
| **Listing** (`Listing.ts`) | Yes (`deletedAt`, `status: 'archived'`) | `ownerId`, `title`, `category`, `subcategory`, `price`, `pricePeriod`, `securityDeposit`, `location.{address,city,province,area,lat,lng}`, `images[]`, `features[]`, `rules[]`, `instantBooking`, `status`, `featured`, `rating`, `reviewCount`, `views`, `expiresAt` | `{ status, category, deletedAt }`, `{ 'location.city', status, deletedAt }`, `{ ownerId, status, deletedAt }`, `{ featured, status, createdAt }`, `{ price }` |
| **Booking** (`Booking.ts`) | No | `listingId`, `renterId`, `ownerId`, `startDate`, `endDate`, `durationUnits`, `guests`, `subtotal`, `serviceFee`, `securityDeposit`, `totalAmount`, `status`, `paymentStatus`, `hasReview`, `idempotencyKey` | `{ listingId, status, startDate, endDate }`, `{ renterId, createdAt }`, `{ ownerId, createdAt }`, `{ idempotencyKey, renterId }` (unique sparse) |
| **Payment** (`Payment.ts`) | No | `bookingId`, `userId`, `amount`, `currency`, `method`, `status`, `transactionRef` (unique), `gatewayMessage`, `webhookEvents[]` | `bookingId`, `userId`, `transactionRef` (unique), `{ bookingId, createdAt }` |
| **Review** (`Review.ts`) | No | `listingId`, `bookingId` (unique), `reviewerId`, `rating` (1–5), `comment`, `ownerResponse.{text,respondedAt}` | `{ listingId, createdAt }`, `bookingId` (unique), `reviewerId` |
| **Conversation** (`Conversation.ts`) | No | `listingId`, `bookingId`, `participantIds[]`, `participants[]`, `lastMessage`, `lastMessageAt` | `{ participantIds, lastMessageAt }`, `{ listingId, participantIds }` |
| **Message** (`Conversation.ts`) | No | `conversationId`, `senderId`, `senderName`, `text`, `read` | `{ conversationId, createdAt }` |
| **EmergencyContact** (`TrustAndPlatform.ts`) | No | `userId`, `name`, `relationship`, `phone`, `city`, `isPrimary` | `{ userId, isPrimary }` |
| **Dispute** (`TrustAndPlatform.ts`) | Yes (`deletedAt`, `status: 'closed'`) | `bookingId`, `reporterId`, `reason`, `subject`, `description`, `requestedResolution`, `status`, `updates[]` | `{ reporterId, deletedAt, createdAt }`, `{ status, deletedAt, createdAt }` |
| **Ad** (`TrustAndPlatform.ts`) | No | `title`, `description`, `ctaLabel`, `ctaLink`, `placement`, `active` | `{ active, placement }` |

---

## 4. API Route Map Overview

All endpoints live under `/api/v1` (with `/api/*` mirrored as a backwards-compatible alias) and return:
```json
{
  "success": true,
  "data": {},
  "message": "Human-readable status message.",
  "error": null,
  "meta": { "page": 1, "limit": 12, "total": 9, "totalPages": 1 }
}
```

| Domain | Base Path | Endpoints |
|---|---|---|
| **System** | `/api/v1` | `GET /health`, `GET /categories` |
| **Auth** | `/api/v1/auth` | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `POST /switch-role`, `POST /enable-hosting`, `POST /verify-step` |
| **Profile** | `/api/v1/profile` | `GET /`, `PUT /`, `PUT /password` |
| **Listings** | `/api/v1/listings` | `GET /`, `GET /mine`, `GET /owner/me`, `POST /upload`, `GET /:id`, `POST /`, `PUT /:id`, `PATCH /:id/status`, `DELETE /:id` |
| **Bookings** | `/api/v1/bookings` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id/status` |
| **Payments** | `/api/v1/payments` | `POST /process`, `GET /booking/:bookingId`, `POST /webhooks/:provider` |
| **Reviews** | `/api/v1/reviews` | `GET /listing/:listingId`, `POST /`, `POST /:id/respond` |
| **Messaging** | `/api/v1/conversations` | `GET /`, `POST /`, `GET /:id/messages`, `POST /:id/messages` |
| **Dashboard** | `/api/v1/dashboard` | `GET /summary` |
| **Subscriptions** | `/api/v1/subscriptions` | `POST /upgrade`, `POST /cancel` |
| **Safety & Disputes** | `/api/v1/emergency-contacts`, `/api/v1/disputes` | `GET/POST/DELETE /emergency-contacts`, `GET/POST /disputes`, `PATCH /disputes/:id/resolve`, `DELETE /disputes/:id` |
| **Ads** | `/api/v1/ads` (alias `/api/v1/ad-display`) | `GET /` |

For exact schemas, status codes, and example payloads, see [`/docs/API_REFERENCE.md`](./API_REFERENCE.md).
