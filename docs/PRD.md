# Product Requirements Document (PRD) — MyRental Marketplace

**Version:** 1.0.0  
**Product:** MyRental Marketplace (`myrental.pk`)  
**Market Focus:** Pakistan (with international USD subscription support & English/Urdu RTL localization)

---

## 1. Product Overview

**MyRental Marketplace** is a unified, trust-first peer-to-peer rental platform enabling individuals and businesses across Pakistan to rent and list assets across **8 strictly validated categories**: Property, Vehicles, Couture & Apparel, Equipment, Service Providers, Equestrian & Animals, Boats & Marine, and Air Transport.

Unlike fragmented classifieds boards that lack verification, escrow protection, or structured availability calendars, MyRental combines multi-step identity verification (including Pakistani CNIC checks), atomic conflict-free booking schedules, local Pakistani payment rails (JazzCash, Easypaisa, Visa/Mastercard, IBFT Bank Transfer), direct host-renter messaging, verified post-rental reviews, emergency safety contacts, and an admin-moderated dispute resolution center.

---

## 2. Problem Statement

Renters and asset owners in Pakistan face four recurring friction points on general-purpose classifieds sites:
1. **Unverified counterparties & fraud risk:** No standardized CNIC, phone, or identity verification badges.
2. **Double-bookings & uncoordinated availability:** Listings lack date-range conflict checks or instant booking confirmation.
3. **Unsafe payment handovers:** Renters hesitate to send deposits upfront without escrow visibility or local mobile wallet checkout (JazzCash / Easypaisa).
4. **Fragmented multi-vertical discovery:** Renting a wedding villa, executive SUV, bridal couture, cinema camera crew, and ceremonial horse requires five separate platforms with inconsistent pricing and terms.

MyRental solves these in a single multi-category MERN web application with strict taxonomy enforcement, transparent escrow fee breakdowns (5% platform escrow fee + refundable security deposit), and role-aware workspaces.

---

## 3. Target Users & Personas

| Persona | Profile | Primary Goals |
|---|---|---|
| **Renter** (`renter`) | Urban professionals, families, event planners, filmmakers, travelers in Lahore, Islamabad, Karachi, and beyond. | Search verified rentals by city/category/price/dates, inspect transparent pricing, book without double-booking conflicts, pay via JazzCash/Easypaisa/Card/IBFT, message hosts, and leave verified reviews. |
| **Host / Asset Owner** (`owner`) | Property owners, fleet managers, couture ateliers, equipment houses, yacht/charter operators. | Publish structured multi-category listings, manage live/paused/archived status, approve or decline booking requests, respond to verified reviews, and track earnings/views. |
| **Dual-Role Member** (`dual_role`) | Power users who both rent assets and monetize their own idle inventory. | Seamlessly switch between Renter and Host workspaces from a single account without re-registering. Renters can also upgrade to Dual Role in one click. |
| **Platform Moderator / Admin** (`moderator`, `admin`) | MyRental Trust & Safety and Operations team. | Monitor platform GMV, verified user ratio, active listings, open disputes, and mediate/resolve escrow dispute cases. |

---

## 4. Feature Matrix by Category

### 4.1 Discovery, Search & Taxonomy
- **Strict 8-Category Taxonomy (`shared/categories.ts`):**
  1. `property` — Apartments, Houses & Villas, Commercial Spaces, Event Spaces, Farmhouses, Rooms & Hostels
  2. `vehicles` — Cars, Motorcycles, Bicycles, Trucks & Loaders, Rickshaws, Trailers, Heavy Machinery
  3. `clothes` — Wedding & Formal, Designer Outfits, Seasonal Clothing, Costumes, Accessories, Maternity & Kids
  4. `equipment` — Farming Equipment, Electronics, Medical Equipment, Kitchen & Catering, Sports & Fitness, Gaming Items
  5. `service_providers` — Skilled Workers, Technical Staff, Event Staff, Agricultural Labor, Domestic Help, Drivers, Medical Services, Pilot Services
  6. `animals` — Pets & Breeding, Working Animals, Veterinary Services
  7. `boat` — Fishing Boats, Passenger Ferries, Recreational Boats, Yachts & Speedboats, Cargo Vessels, Boat Equipment
  8. `air_transport` — Charter Planes, Helicopter Services, Air Ambulance, Cargo Aircraft, Pilot Services
- **Multi-Mode Search (`/search`):** Keyword search, city selector (8 major Pakistani cities with coordinates), category/subcategory cascade, min/max PKR price range, Instant Booking toggle, sorting (`newest`, `price_asc`, `price_desc`, `rating`), server-backed pagination, and Grid / List / Interactive Pakistan Map views.
- **Category Landing Pages (`/category/:slug`):** Editorial banner, quick subcategory pills, and live filtered catalog.
- **Bilingual Support:** English (`en`, LTR) and Urdu (`ur`, RTL) toggle persisted in context with automatic document `dir` switching.

### 4.2 Listing Creation & Management
- **4-Step Host Wizard (`/create-listing`):** Category & validated subcategory selection → Title, description, city/area/address → Pricing (`hour`/`day`/`week`/`month`), refundable deposit, max guests/units, instant booking toggle, features, rules → Review & Publish.
- **Host Inventory Manager (`/my-listings`):** View listing stats (views, status, rate), pause/reactivate listings (`PATCH /api/v1/listings/:id/status`), and soft-delete/archive listings (`DELETE /api/v1/listings/:id`).
- **Media Upload Validation (`POST /api/v1/listings/upload`):** Multipart upload endpoint verifying both MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), max 5 MB size, and binary magic-byte file signatures.

### 4.3 Bookings & Pricing Engine
- **Deterministic Pricing (`shared/pricing.ts`):** Computes duration units (`hour`, `day`, `week`, `month`), base subtotal, 5% platform escrow fee, refundable security deposit, and total payable.
- **Availability Conflict Prevention:** Listing detail pages inspect `bookedRanges` on the client; the backend enforces per-listing locking + MongoDB transactions (when replica set is available) to reject overlapping bookings with `409 Conflict`.
- **Idempotent Booking Creation:** Clients send an `Idempotency-Key` header; repeated submissions return the existing booking (`200 OK`) instead of creating duplicates.
- **Booking Lifecycle (`/my-bookings`):** `pending` → `confirmed` (instant or host accept) → `completed` (host/admin marks handover complete), plus `declined` or `cancelled` (with automatic payment status transition to `refunded` when cancelling a paid booking).

### 4.4 Payments & Escrow Checkout
- **Local & Card Payment Methods (`/payment/:bookingId`):**
  - **JazzCash** (Pakistani `03XX-XXXXXXX` mobile validation + 4–6 digit MPIN)
  - **Easypaisa** (Pakistani `03XX-XXXXXXX` mobile validation + 4–6 digit MPIN)
  - **Debit / Credit Card** (Luhn algorithm validation, `MM/YY` expiry, CVC)
  - **IBFT Bank Transfer** (Meezan Bank Escrow IBAN display + transaction reference)
- **Signed Gateway Webhooks (`POST /api/v1/payments/webhooks/:provider`):** Cryptographic HMAC-SHA256 signature verification, payment amount integrity check against the booking total, and `eventId` replay deduplication.

### 4.5 Trust, Safety, Verification & Social
- **5-Step Identity Verification (`/verification`):** Email, Phone, Pakistani CNIC (`XXXXX-XXXXXXX-X`), Biometric, and Face match steps. Completing all 5 sets `verificationStatus: 'verified'`, unlocking the Verified Host/Renter badge.
- **Direct Messaging (`/messages`):** Listing-linked conversation threads between renters and hosts with unread counters and read-state synchronization.
- **Verified Post-Booking Reviews:** Only renters with `completed` bookings can publish reviews (`POST /api/v1/reviews`); listing ratings recalculate automatically; listing hosts can post an official reply (`POST /api/v1/reviews/:id/respond`).
- **Emergency Contacts (`/emergency-contacts`):** Quick-dial Pakistani helplines (`15`, `1122`, `130`) plus personal primary/secondary emergency contact CRUD.
- **Dispute Resolution Center (`/disputes`):** File cases tied to optional booking IDs (`payment_issue`, `misrepresentation`, `damage`, `no_show`, `safety`, `other`), view mediation timeline updates, and allow Admins/Moderators to resolve cases (`PATCH /api/v1/disputes/:id/resolve`) with soft-delete archival support.

### 4.6 Membership Tiers & Ad Governance
- **Free Tier (`Rs. 0`):** Access to all 8 categories, 48-hour listing duration, displays sponsored announcement banners (`AdBanner`).
- **Premium Tier (`Rs. 500/mo` or `$7.99/mo` USD):** 100% ad-free experience, 30-day listing duration, automatic featured placement on new listings, and priority dispute support.

---

## 5. User Roles & Permissions Matrix

Permissions are defined centrally in `shared/rbac.ts` and enforced on the server via `requireAuth`, `requireRole`, and `requirePermission` middleware.

| Capability | `renter` | `owner` | `dual_role` | `moderator` | `admin` |
|---|---|---|---|---|---|
| Browse, search & view listings | Yes | Yes | Yes | Yes | Yes |
| Book listings & pay via escrow | Yes | Yes (others' listings) | Yes | No | Yes |
| Upgrade to Host Mode (`enable-hosting`) | Yes | N/A | N/A | N/A | N/A |
| Switch active workspace (`switch-role`) | No | No | Yes (`renter` ↔ `owner`) | No | Yes |
| Create / edit / pause / archive own listings | No | Yes | Yes | No | Yes (any) |
| Accept / decline / complete incoming bookings | No | Yes (own) | Yes (own) | No | Yes |
| Submit review on completed booking | Yes | Yes (as renter) | Yes | No | Yes |
| Reply to listing reviews | No | Yes (own) | Yes (own) | No | Yes |
| Direct messaging, emergency contacts, profile | Yes | Yes | Yes | Yes | Yes |
| File dispute cases & view own cases | Yes | Yes | Yes | Yes | Yes |
| View all disputes & resolve cases | No | No | No | Yes | Yes |
| View platform-wide Admin KPIs on Dashboard | No | No | No | No | Yes |

---

## 6. Out-of-Scope / Future Considerations

The following items are intentionally deferred for future iterations in Antigravity IDE or production rollout:
- **Live Cloud Object Storage (S3 / GCS / Cloudinary):** Currently `/api/v1/listings/upload` validates MIME, size, and binary magic bytes and returns a verified media metadata record; wiring binary persistence to S3/Cloudinary is a clean next step.
- **Live Payment Gateway Merchant Credentials:** Checkout currently validates real formats (Pakistani mobile numbers, Luhn cards, IBFT refs) and provides production-ready HMAC-SHA256 webhook handlers; connecting live JazzCash/Easypaisa/Stripe merchant redirect APIs requires merchant onboarding credentials.
- **Real-Time WebSocket Messaging (`Socket.IO`):** Messaging currently persists and syncs via REST endpoints; adding WebSocket push delivery and typing indicators is a natural upgrade.
- **External Map Tiles (Google Maps / Mapbox):** The current Pakistan Rental Map plots real latitude/longitude projections cleanly without API key dependencies; swapping in Google Maps or Leaflet tiles is straightforward using existing `location.lat` / `location.lng` fields.
- **Automated Email/SMS OTP Delivery (Twilio / SendGrid):** Verification steps currently update server state directly; integrating SMS/email OTP delivery and NADRA CNIC verification APIs is recommended before public launch.
