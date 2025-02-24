# MyRental Marketplace — Documentation & Setup Guide

**MyRental Marketplace** is a production-ready MERN (MongoDB, Express, React, Node.js + TypeScript) multi-category peer-to-peer rental platform built for Pakistan. It covers 8 strictly validated rental categories, identity verification, atomic conflict-free bookings, local Pakistani payment rails (JazzCash, Easypaisa, Cards, IBFT) with HMAC-signed webhooks, direct messaging, verified reviews, emergency safety contacts, and dispute mediation.

---

## Documentation Index

| Document | Purpose |
|---|---|
| [`PRD.md`](./PRD.md) | Product Requirements Document — vision, personas, 8-category feature matrix, RBAC permissions, roadmap |
| [`TRD.md`](./TRD.md) | Technical Requirements Document — stack rationale, security/performance NFRs, payment/DB integrations |
| [`SYSTEM_DESIGN.md`](./SYSTEM_DESIGN.md) | Architecture diagram, folder structure breakdown, Mongoose ER schema & indexes, route overview |
| [`FLOW.md`](./FLOW.md) | Step-by-step user flows, JWT access/refresh rotation lifecycle, booking lock & webhook verification |
| [`API_REFERENCE.md`](./API_REFERENCE.md) | Complete endpoint-by-endpoint `/api/v1` specification (methods, RBAC, payloads, status codes) |
| [`SECURITY.md`](./SECURITY.md) | Security architecture (bcrypt, JWT cookies, RBAC, Zod, NoSQL sanitizer, Helmet, CORS, uploads, webhooks) |
| [`CHANGELOG.md`](./CHANGELOG.md) | Chronological history from vanilla HTML/CSS/JS conversion through backend hardening & consolidation |

---

## Prerequisites

- **Node.js:** `v20.x` or `v22.x` (LTS recommended)
- **npm:** `v10+`
- **MongoDB (Optional for local dev, Required for production):** Local MongoDB 6+/7+ or MongoDB Atlas cluster.
  > **Zero-config local dev:** If `MONGODB_URI` is left blank or placeholder in development/test, MyRental automatically boots with a deterministic, pre-seeded in-memory repository so every feature and test works immediately out of the box.

---

## Setup Instructions (From Zero)

### 1. Clone & Install Dependencies
```bash
git clone <your-repo-url>
cd myrental-marketplace
npm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
Edit `.env` as needed:
- For **local development without MongoDB**, you can run immediately with defaults.
- For **local development with MongoDB**, set `MONGODB_URI="mongodb://127.0.0.1:27017/myrental"` (or your Atlas URI).
- For **production (`NODE_ENV=production`)**, you **must** set:
  - `MONGODB_URI`
  - `JWT_ACCESS_SECRET` (minimum 32 characters)
  - `JWT_REFRESH_SECRET` (minimum 32 characters, distinct from `JWT_ACCESS_SECRET`)
  - `JAZZCASH_WEBHOOK_SECRET`, `EASYPAISA_WEBHOOK_SECRET`, `CARD_WEBHOOK_SECRET`
  - `APP_URL` and `CORS_ALLOWED_ORIGINS`

### 3. Seed MongoDB (Optional — When Using Live MongoDB)
```bash
# Seed initial collections if database is empty
npm run seed

# Wipe all collections and re-seed fresh demo data
npm run seed -- --reset
```
*(In in-memory dev mode, simply restarting `npm run dev` resets all data to the clean deterministic seed state.)*

### 4. Run Development Server
```bash
npm run dev
```
- Express API & Vite React SPA both serve on **`http://localhost:3000`**.
- Health check: `GET http://localhost:3000/api/v1/health`

### 5. Run Tests & Type Check
```bash
# Run full unit + HTTP integration test suite (26 tests)
npm test

# TypeScript strict type-check across frontend, backend, and shared modules
npm run lint
```

### 6. Production Build & Start
```bash
# Compile React SPA into /dist
npm run build

# Start production server (requires NODE_ENV=production env vars or Node 22+ TS support / tsx)
npm start
# Or explicitly with tsx:
NODE_ENV=production npx tsx server.ts
```

---

## Demo Accounts (Pre-Seeded)

All demo accounts share the password **`Password123!`** (hashed with `bcrypt` in `server/db/seedData.ts`):

| Email | Password | Role | Active Mode | Plan | Verification |
|---|---|---|---|---|---|
| `owner@myrental.pk` | `Password123!` | `dual_role` | `owner` | Premium (`paid`) | Verified |
| `renter@myrental.pk` | `Password123!` | `renter` | `renter` | Free (`free`) | Pending |
| `dual@myrental.pk` | `Password123!` | `dual_role` | `renter` | Premium (`paid`) | Verified |
| `admin@myrental.pk` | `Password123!` | `admin` | `admin` | Premium (`paid`) | Verified |

---

## Folder Structure Summary

```text
/
├── server.ts            # Unified HTTP server entry (Express API + Vite/dist SPA)
├── shared/              # Shared TypeScript DTOs, 8-category taxonomy, pricing, RBAC, unit tests
├── server/
│   ├── app.ts           # Express app composition & middleware pipeline
│   ├── config/          # env.ts (Zod), db.ts (Mongoose retry), logger.ts (Winston/Morgan)
│   ├── models/          # 12 Mongoose schemas with compound indexes & soft-delete support
│   ├── middleware/      # auth, errorHandler, rateLimit, requestContext, sanitize, upload, validate
│   ├── services/        # notificationService (Nodemailer SMTP/console + SMS + in-app), bookingExpiryService
│   ├── validators/      # Zod request validation schemas
│   ├── controllers/     # Thin-route business logic controllers
│   ├── routes/          # /api/v1 REST routers
│   ├── db/              # store.ts (Mongo/Memory dual repo), seedData.ts, seed.ts CLI
│   ├── utils/           # bookingLock.ts, tokens.ts, webhookSignature.ts, response.ts
│   └── tests/           # Supertest HTTP integration suite (7 suites)
├── src/
│   ├── api/             # client.ts (in-memory JWT + automatic refresh rotation)
│   ├── context/         # AuthContext, I18nContext (EN/UR RTL), ToastContext
│   ├── components/      # Header, Footer, ListingCard, AdBanner
│   ├── pages/           # 19 full-featured React pages
│   └── assets/images/   # Local rental photography
└── docs/                # PRD, TRD, System Design, Flows, API Reference, Security, Changelog
```
