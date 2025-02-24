# API Reference — MyRental Marketplace (`/api/v1`)

**Version:** 1.0.0  
**Base URL:** `http://localhost:3000/api/v1` *(legacy `/api/*` mirrored for backwards compatibility)*

---

## Response Envelope Standard

Every API endpoint returns a uniform JSON envelope:

### Success (`200` / `201`)
```json
{
  "success": true,
  "data": { "...": "..." },
  "message": "Operation succeeded.",
  "error": null
}
```
Paginated endpoints also include a top-level `meta` object:
```json
{
  "success": true,
  "data": { "listings": [], "total": 9 },
  "message": "Listings fetched successfully.",
  "error": null,
  "meta": { "page": 1, "limit": 6, "total": 9, "totalPages": 2 }
}
```

### Error (`400` / `401` / `403` / `404` / `409` / `413` / `429` / `500`)
```json
{
  "success": false,
  "data": null,
  "message": "Human-readable error summary.",
  "error": "Human-readable error summary."
}
```

---

## 1. System & Taxonomy

| Method | Endpoint | Auth / Roles | Description | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/health` | Public | Returns service health, API version, active database driver (`mongodb` or `in-memory`), and timestamp. | `200` |
| `GET` | `/api/v1/categories` | Public | Returns all 8 strictly validated categories, Urdu translations, subcategories, and rating criteria. | `200` |

---

## 2. Authentication & Verification (`/api/v1/auth`)

| Method | Endpoint | Auth / Roles | Request Body / Headers | Response `data` | Status |
|---|---|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public (Rate-limited) | `{ firstName, lastName, email, phone?, password(>=8), role?, accountType?, city? }` | `{ user, accessToken, token }` + `HttpOnly` refresh cookie | `201`, `400`, `409` |
| `POST` | `/api/v1/auth/login` | Public (Rate-limited) | `{ email, password }` | `{ user, accessToken, token }` + `HttpOnly` refresh cookie | `200`, `400`, `401` |
| `POST` | `/api/v1/auth/refresh` | Refresh Cookie + Origin check (Rate-limited) | Cookie: `myrental_refresh_token` | `{ user, accessToken, token }` + rotated `HttpOnly` cookie | `200`, `401`, `403` |
| `POST` | `/api/v1/auth/logout` | Optional Cookie + Origin check | Cookie: `myrental_refresh_token` | `{ ok: true }` + clears cookie | `200` |
| `GET` | `/api/v1/auth/me` | Optional Bearer JWT | Header: `Authorization: Bearer <token>` | `{ user: UserDTO \| null }` | `200` |
| `POST` | `/api/v1/auth/switch-role` | Auth (`all roles`) | `{ activeRole: 'renter' \| 'owner' \| 'admin' }` | `{ user }` | `200`, `401`, `403` |
| `POST` | `/api/v1/auth/enable-hosting` | Auth (`all roles`) | *(none)* — upgrades `renter` → `dual_role`, sets `activeRole: 'owner'` | `{ user, accessToken, token }` | `200`, `401` |
| `POST` | `/api/v1/auth/verify-step` | Auth (`all roles`) | `{ step: 'email'\|'phone'\|'idCard'\|'biometric'\|'face', cnicNumber? }` | `{ user }` | `200`, `400`, `401` |

---

## 3. Profile & Password (`/api/v1/profile`)

| Method | Endpoint | Auth / Roles | Request Body | Response `data` | Status |
|---|---|---|---|---|---|
| `GET` | `/api/v1/profile` | Auth (`all roles`) | — | `{ user }` | `200`, `401` |
| `PUT` | `/api/v1/profile` | Auth (`all roles`) | `{ firstName?, lastName?, phone?, city?, bio?, language?, currency?, notifications? }` | `{ user }` | `200`, `400`, `401` |
| `PUT` | `/api/v1/profile/password` | Auth (`all roles`, Rate-limited) | `{ currentPassword, newPassword(>=8) }` | `{ ok: true, accessToken, token }` + revokes all prior refresh tokens & sets rotated cookie | `200`, `400`, `401` |

---

## 4. Listings & Media Upload (`/api/v1/listings`)

| Method | Endpoint | Auth / Roles | Query / Body | Response `data` | Status |
|---|---|---|---|---|---|
| `GET` | `/api/v1/listings` | Public | Query: `q`, `category`, `subcategory`, `city`, `minPrice`, `maxPrice`, `instantBooking`, `featured`, `sort` (`newest`\|`price_asc`\|`price_desc`\|`rating`), `page` (`>=1`), `limit` (`1..50`) | `{ listings, total }` + `meta` | `200`, `400` |
| `GET` | `/api/v1/listings/mine` *(alias `/owner/me`)* | Auth (`owner`, `dual_role`, `admin`) | — | `{ listings }` (non-archived host listings) | `200`, `401`, `403` |
| `POST` | `/api/v1/listings/upload` | Auth (`owner`, `dual_role`, `admin`) | `multipart/form-data` field `file` (JPEG/PNG/WebP/PDF, max 5 MB, magic-byte verified) | `{ media: { id, filename, mimeType, sizeBytes, verifiedSignature } }` | `201`, `400`, `413` |
| `GET` | `/api/v1/listings/:id` | Public | — | `{ listing, reviews, bookedRanges, bookedDates, ownerStats }` | `200`, `404` |
| `POST` | `/api/v1/listings` | Auth (`owner`, `dual_role`, `admin`) + `createListing` perm | `{ title, description, category, subcategory, price, pricePeriod, securityDeposit?, city, area?, address, maxGuests?, instantBooking?, images?, features?, rules?, specifications? }` | `{ listing }` | `201`, `400`, `401`, `403` |
| `PUT` | `/api/v1/listings/:id` | Auth (Owner or `admin`) | Partial listing update fields (category/subcategory validated) | `{ listing }` | `200`, `400`, `403`, `404` |
| `PATCH` | `/api/v1/listings/:id/status` | Auth (Owner or `admin`) | `{ status: 'active' \| 'paused' \| 'draft' }` | `{ listing }` | `200`, `400`, `403`, `404` |
| `DELETE` | `/api/v1/listings/:id` | Auth (Owner or `admin`) | Soft-deletes listing (`status: 'archived'`, `deletedAt` timestamp) | `{ ok: true }` | `200`, `403`, `404` |

---

## 5. Bookings (`/api/v1/bookings`)

| Method | Endpoint | Auth / Roles | Query / Headers / Body | Response `data` | Status |
|---|---|---|---|---|---|
| `GET` | `/api/v1/bookings` | Auth (`all roles`) | Query: `view` (or alias `role`): `'renter'` (default), `'owner'`, `'all'` (admin only) | `{ bookings }` | `200`, `401` |
| `GET` | `/api/v1/bookings/:id` | Auth (Renter, Owner, or `admin`) | — | `{ booking }` | `200`, `403`, `404` |
| `POST` | `/api/v1/bookings` | Auth (`renter`, `owner`, `dual_role`, `admin`) | Header (recommended): `Idempotency-Key: <uuid>`<br/>Body: `{ listingId, startDate, endDate, guests?, specialRequests?, idempotencyKey? }` | `{ booking, idempotentReplay? }` | `201`, `200` (replay), `400`, `404`, `409` (overlap) |
| `PATCH` | `/api/v1/bookings/:id/status` | Auth (Renter/Owner/Admin per action) | `{ action: 'cancel' \| 'accept' \| 'decline' \| 'complete' }` | `{ booking }` | `200`, `400`, `403`, `404` |

---

## 6. Payments & Signed Webhooks (`/api/v1/payments`)

| Method | Endpoint | Auth / Roles | Headers / Body | Response `data` | Status |
|---|---|---|---|---|---|
| `POST` | `/api/v1/payments/process` | Auth (Renter or `admin`, Rate-limited) | `{ bookingId, method: 'jazzcash'\|'easypaisa'\|'card'\|'bank_transfer', mobileNumber?, mpin?, cardHolder?, cardNumber?, cardExpiry?, cardCvc?, bankReference? }` | `{ payment, booking }` | `201`, `400`, `403`, `404` |
| `GET` | `/api/v1/payments/booking/:bookingId` | Auth (Renter, Owner, or `admin`) | — | `{ payment: PaymentDTO \| null, booking }` | `200`, `403`, `404` |
| `POST` | `/api/v1/payments/webhooks/:provider` | HMAC-SHA256 Signed (`jazzcash`, `easypaisa`, `card`) | Header: `X-Webhook-Signature: <hex>`<br/>Body: `{ eventId, transactionRef, bookingId, status: 'completed'\|'failed'\|'refunded', amount, gatewayMessage? }` | `{ payment, booking, duplicateEvent? }` | `200`, `400` (amount mismatch), `401` (invalid sig), `404` |

---

## 7. Reviews, Messaging, Dashboard, Subscriptions, Safety & Ads

### Reviews (`/api/v1/reviews`)
| Method | Endpoint | Auth / Roles | Body | Response `data` | Status |
|---|---|---|---|---|---|
| `GET` | `/api/v1/reviews/listing/:listingId` | Public | — | `{ reviews }` | `200` |
| `POST` | `/api/v1/reviews` | Auth (Renter of completed booking) | `{ bookingId, rating(1..5), comment(>=10) }` | `{ review }` | `201`, `400`, `403`, `404`, `409` |
| `POST` | `/api/v1/reviews/:id/respond` | Auth (`owner`, `dual_role`, `admin` — listing owner) | `{ text(>=5) }` | `{ review }` | `200`, `400`, `403`, `404` |

### Messaging (`/api/v1/conversations`)
| Method | Endpoint | Auth / Roles | Body | Response `data` | Status |
|---|---|---|---|---|---|
| `GET` | `/api/v1/conversations` | Auth (`all roles`) | — | `{ conversations }` | `200` |
| `POST` | `/api/v1/conversations` | Auth (`all roles`) | `{ listingId?, recipientId?, bookingId? }` | `{ conversation }` | `201`, `400`, `404` |
| `GET` | `/api/v1/conversations/:id/messages` | Auth (Participant or `admin`) | Marks incoming messages as read | `{ messages }` | `200`, `403`, `404` |
| `POST` | `/api/v1/conversations/:id/messages` | Auth (Participant or `admin`) | `{ text(1..2000) }` | `{ message }` | `201`, `400`, `403`, `404` |

### Dashboard (`/api/v1/dashboard`)
| Method | Endpoint | Auth / Roles | Response `data` | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/dashboard/summary` | Auth (`all roles`) | `{ renterStats, ownerStats, recentRenterBookings, recentOwnerBookings, adminStats (admin only) }` | `200` |

### Subscriptions (`/api/v1/subscriptions`)
| Method | Endpoint | Auth / Roles | Body | Response `data` | Status |
|---|---|---|---|---|---|
| `POST` | `/api/v1/subscriptions/upgrade` | Auth (`all roles`) | `{ plan: 'monthly_pkr' \| 'monthly_usd', paymentMethod? }` | `{ user }` | `200`, `400` |
| `POST` | `/api/v1/subscriptions/cancel` | Auth (`all roles`) | — | `{ user }` | `200` |

### Emergency Contacts (`/api/v1/emergency-contacts`)
| Method | Endpoint | Auth / Roles | Body | Response `data` | Status |
|---|---|---|---|---|---|
| `GET` | `/api/v1/emergency-contacts` | Auth (`all roles`) | — | `{ contacts }` | `200` |
| `POST` | `/api/v1/emergency-contacts` | Auth (`all roles`) | `{ name, relationship, phone, city?, isPrimary? }` | `{ contact }` | `201`, `400` |
| `DELETE` | `/api/v1/emergency-contacts/:id` | Auth (Owner of contact) | — | `{ ok: true }` | `200`, `404` |

### Disputes (`/api/v1/disputes`)
| Method | Endpoint | Auth / Roles | Body | Response `data` | Status |
|---|---|---|---|---|---|
| `GET` | `/api/v1/disputes` | Auth (`all roles`; Admin/Mod sees all, users see own) | — | `{ disputes }` | `200` |
| `POST` | `/api/v1/disputes` | Auth (`all roles`) | `{ bookingId?, reason, subject, description(>=15), requestedResolution? }` | `{ dispute }` | `201`, `400` |
| `PATCH` | `/api/v1/disputes/:id/resolve` | Auth (`admin`, `moderator`) | `{ note? }` | `{ dispute }` | `200`, `403`, `404` |
| `DELETE` | `/api/v1/disputes/:id` | Auth (Reporter, `admin`, or `moderator`) | Soft-deletes dispute (`status: 'closed'`, `deletedAt`) | `{ ok: true }` | `200`, `403`, `404` |

### Ads (`/api/v1/ads` & alias `/api/v1/ad-display`)
| Method | Endpoint | Auth / Roles | Response `data` | Status |
|---|---|---|---|---|
| `GET` | `/api/v1/ads` | Optional Auth | `{ showAds: boolean, ads: AdDTO[] }` (`showAds: false` for `paid` accounts) | `200` |
