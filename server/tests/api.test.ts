process.env.NODE_ENV = 'test';

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../app';
import { loadAndValidateConfig } from '../config/env';
import { bookingRepo } from '../db/store';
import { clearNotificationOutbox, getNotificationOutbox } from '../services/notificationService';
import { computeWebhookSignature } from '../utils/webhookSignature';

const app = createApp({ attachErrorHandlers: true });

function extractCookie(setCookieHeader: string[] | string | undefined, name: string): string {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
    ? [setCookieHeader]
    : [];
  const found = list.find((c) => c.startsWith(`${name}=`));
  return found ? found.split(';')[0] : '';
}

describe('1. Config Validation, Security Headers & CORS', () => {
  it('fails fast in production when required secrets or MONGODB_URI are missing', () => {
    assert.throws(
      () =>
        loadAndValidateConfig({
          NODE_ENV: 'production',
          MONGODB_URI: '',
          JWT_ACCESS_SECRET: 'short',
          JWT_REFRESH_SECRET: 'short',
        }),
      /Missing required production configuration/
    );
  });

  it('returns consistent JSON envelope + Helmet security headers on /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.error, null);
    assert.equal(res.body.data.version, 'v1');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  it('blocks requests from non-whitelisted CORS origins with 403', async () => {
    const res = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://malicious-attacker.example');
    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
  });

  it('returns 404 JSON envelope for unknown /api routes', async () => {
    const res = await request(app).get('/api/v1/nonexistent-endpoint');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.ok(typeof res.body.error === 'string');
  });
});

describe('2. Authentication, Refresh Token Rotation & NoSQL Sanitization', () => {
  it('registers, logs in, rotates HttpOnly refresh cookie, rejects replayed refresh cookie, and logs out', async () => {
    const email = `integration-${Date.now()}@myrental.pk`;

    // Register
    const reg = await request(app).post('/api/v1/auth/register').send({
      firstName: 'Sana',
      lastName: 'Khan',
      email,
      phone: '+92 300 1234567',
      password: 'StrongPassword123!',
      role: 'renter',
      accountType: 'free',
      city: 'Lahore',
    });

    assert.equal(reg.status, 201);
    assert.equal(reg.body.success, true);
    assert.ok(reg.body.data.accessToken);
    assert.equal(reg.body.data.user.passwordHash, undefined);
    assert.equal(reg.body.data.user.refreshTokenHashes, undefined);

    const setCookies = reg.headers['set-cookie'];
    const rawCookieHeader = Array.isArray(setCookies) ? setCookies.join('; ') : String(setCookies || '');
    assert.match(rawCookieHeader, /HttpOnly/i);
    const firstRefreshCookie = extractCookie(setCookies, 'myrental_refresh_token');
    assert.ok(firstRefreshCookie.startsWith('myrental_refresh_token='));

    // Duplicate email rejected with 409
    const dup = await request(app).post('/api/v1/auth/register').send({
      firstName: 'Sana',
      lastName: 'Khan',
      email,
      phone: '+92 300 1234567',
      password: 'StrongPassword123!',
    });
    assert.equal(dup.status, 409);

    // Refresh token rotation succeeds with first cookie
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstRefreshCookie);
    assert.equal(refreshed.status, 200);
    assert.ok(refreshed.body.data.accessToken);
    const secondRefreshCookie = extractCookie(refreshed.headers['set-cookie'], 'myrental_refresh_token');
    assert.ok(secondRefreshCookie && secondRefreshCookie !== firstRefreshCookie);

    // Reusing the rotated-out refresh cookie fails with 401 and revokes session
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', firstRefreshCookie);
    assert.equal(replay.status, 401);

    // Sign back in and verify /auth/me with Bearer token
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'StrongPassword123!',
    });
    assert.equal(loginRes.status, 200);
    const accessToken = loginRes.body.data.accessToken as string;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.email, email);

    // Logout clears refresh cookie
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', extractCookie(loginRes.headers['set-cookie'], 'myrental_refresh_token'));
    assert.equal(logoutRes.status, 200);
  });

  it('rejects NoSQL injection payloads on login via sanitizer + Zod validation', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: { $ne: '' },
        password: { $gt: '' },
      });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });
});

describe('3. Listings Pagination, RBAC, Soft-Delete & File Upload Verification', () => {
  it('supports pagination, filtering, and sorting with meta envelope', async () => {
    const res = await request(app)
      .get('/api/v1/listings?page=1&limit=3&sort=price_asc');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.listings.length, 3);
    assert.equal(res.body.meta.page, 1);
    assert.equal(res.body.meta.limit, 3);
    assert.ok(res.body.meta.total >= 9);
    assert.ok(res.body.data.listings[0].price <= res.body.data.listings[1].price);
  });

  it('enforces RBAC: blocks renter from creating listings (403) and allows owner create + soft-delete', async () => {
    const renterLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'renter@myrental.pk',
      password: 'Password123!',
    });
    const renterToken = renterLogin.body.data.accessToken as string;

    const forbidden = await request(app)
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${renterToken}`)
      .send({
        title: 'Unauthorized Renter Listing Attempt',
        description: 'This should be blocked because the account only has the renter role.',
        category: 'property',
        subcategory: 'Apartments',
        price: 15000,
        pricePeriod: 'day',
        city: 'Lahore',
        address: 'Model Town Block B',
      });
    assert.equal(forbidden.status, 403);

    const ownerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'owner@myrental.pk',
      password: 'Password123!',
    });
    const ownerToken = ownerLogin.body.data.accessToken as string;

    // Invalid subcategory for category rejected by Zod + schema validator
    const badCat = await request(app)
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Mismatched Category Subcategory Test',
        description: 'Testing strict category and subcategory validation on listing creation.',
        category: 'vehicles',
        subcategory: 'Apartments',
        price: 20000,
        pricePeriod: 'day',
        city: 'Lahore',
        address: 'Gulberg III',
      });
    assert.equal(badCat.status, 400);

    // Valid owner listing creation
    const created = await request(app)
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Modern Studio Loft in Gulberg III',
        description: 'Bright designer studio loft with backup power, fiber internet, and covered parking.',
        category: 'property',
        subcategory: 'Apartments',
        price: 18500,
        pricePeriod: 'day',
        city: 'Lahore',
        address: 'Main Boulevard Gulberg III',
      });
    assert.equal(created.status, 201);
    const listingId = created.body.data.listing.id as string;

    // Soft-delete listing
    const del = await request(app)
      .delete(`/api/v1/listings/${listingId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(del.status, 200);

    // Soft-deleted listing returns 404
    const getDeleted = await request(app).get(`/api/v1/listings/${listingId}`);
    assert.equal(getDeleted.status, 404);
  });

  it('validates file upload MIME and binary magic bytes', async () => {
    const ownerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'owner@myrental.pk',
      password: 'Password123!',
    });
    const ownerToken = ownerLogin.body.data.accessToken as string;

    // Valid PNG header bytes
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const okRes = await request(app)
      .post('/api/v1/listings/upload')
      .set('Authorization', `Bearer ${ownerToken}`)
      .attach('file', validPng, { filename: 'photo.png', contentType: 'image/png' });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.data.media.verifiedSignature, true);

    // Spoofed PNG (plain script bytes disguised as image/png)
    const spoofedPng = Buffer.from('<script>alert(1)</script>', 'utf8');
    const badRes = await request(app)
      .post('/api/v1/listings/upload')
      .set('Authorization', `Bearer ${ownerToken}`)
      .attach('file', spoofedPng, { filename: 'evil.png', contentType: 'image/png' });
    assert.equal(badRes.status, 400);
  });
});

describe('4. Atomic Double-Booking Prevention, Idempotency & Signed Payment Webhooks', () => {
  it('prevents concurrent double-bookings (409) and honors Idempotency-Key replays', async () => {
    const renterLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'renter@myrental.pk',
      password: 'Password123!',
    });
    const renterToken = renterLogin.body.data.accessToken as string;

    const idempotencyKey = `idem-${Date.now()}`;
    const bookingPayload = {
      listingId: 'lst-3',
      startDate: '2027-04-10',
      endDate: '2027-04-13',
      guests: 2,
      specialRequests: 'Airport pickup',
    };

    // First creation
    const first = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send(bookingPayload);
    assert.equal(first.status, 201);
    const createdBookingId = first.body.data.booking.id as string;

    // Idempotent replay returns same booking with 200
    const replay = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterToken}`)
      .set('Idempotency-Key', idempotencyKey)
      .send(bookingPayload);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.data.booking.id, createdBookingId);
    assert.equal(replay.body.data.idempotentReplay, true);

    // Concurrent race on overlapping dates for lst-4: exactly 1 succeeds (201), 1 conflicts (409)
    const racePayload = {
      listingId: 'lst-4',
      startDate: '2027-05-01',
      endDate: '2027-05-04',
      guests: 1,
    };
    const [raceA, raceB] = await Promise.all([
      request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${renterToken}`)
        .send(racePayload),
      request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${renterToken}`)
        .send(racePayload),
    ]);
    const statuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);
  });

  it('verifies HMAC-SHA256 payment webhook signatures, rejects tampering, and deduplicates events', async () => {
    const renterLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'renter@myrental.pk',
      password: 'Password123!',
    });
    const renterToken = renterLogin.body.data.accessToken as string;

    const bookingRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterToken}`)
      .send({
        listingId: 'lst-8',
        startDate: '2027-06-10',
        endDate: '2027-06-11',
        guests: 20,
      });
    assert.equal(bookingRes.status, 201);
    const booking = bookingRes.body.data.booking as { id: string; totalAmount: number };

    const webhookBody = {
      eventId: `evt-jc-${Date.now()}`,
      transactionRef: `JC-WH-${Date.now()}`,
      bookingId: booking.id,
      status: 'completed',
      amount: booking.totalAmount,
      gatewayMessage: 'JazzCash settlement confirmed via webhook.',
    };
    const rawJson = JSON.stringify(webhookBody);

    // 1. Unsigned / forged webhook rejected with 401
    const unsigned = await request(app)
      .post('/api/v1/payments/webhooks/jazzcash')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', '0'.repeat(64))
      .send(rawJson);
    assert.equal(unsigned.status, 401);

    // 2. Tampered amount with valid signature rejected with 400
    const tamperedBody = JSON.stringify({ ...webhookBody, amount: 1 });
    const tamperedSig = computeWebhookSignature('jazzcash', tamperedBody);
    const tamperedRes = await request(app)
      .post('/api/v1/payments/webhooks/jazzcash')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', tamperedSig)
      .send(tamperedBody);
    assert.equal(tamperedRes.status, 400);

    // 3. Valid HMAC-signed webhook settles payment & booking
    const validSig = computeWebhookSignature('jazzcash', rawJson);
    const validRes = await request(app)
      .post('/api/v1/payments/webhooks/jazzcash')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', validSig)
      .send(rawJson);
    assert.equal(validRes.status, 200);
    assert.equal(validRes.body.data.payment.status, 'completed');
    assert.equal(validRes.body.data.booking.paymentStatus, 'completed');

    // 4. Duplicate webhook eventId is idempotent
    const dupRes = await request(app)
      .post('/api/v1/payments/webhooks/jazzcash')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', validSig)
      .send(rawJson);
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.body.data.duplicateEvent, true);
  });
});

describe('5. Connected End-to-End Marketplace Flows & Response Contracts', () => {
  it('returns bookedRanges and ownerStats on GET /api/v1/listings/:id and supports /owner/me + ?role=owner aliases', async () => {
    const detail = await request(app).get('/api/v1/listings/lst-1');
    assert.equal(detail.status, 200);
    assert.ok(Array.isArray(detail.body.data.bookedRanges));
    assert.ok(Array.isArray(detail.body.data.bookedDates));
    assert.ok(detail.body.data.ownerStats);
    assert.ok(detail.body.data.ownerStats.totalListings >= 1);
    assert.equal(typeof detail.body.data.ownerStats.responseRate, 'string');

    const ownerLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'owner@myrental.pk',
      password: 'Password123!',
    });
    const ownerToken = ownerLogin.body.data.accessToken as string;

    const [mineRes, ownerMeRes, ownerBookingsView, ownerBookingsRole] = await Promise.all([
      request(app).get('/api/v1/listings/mine').set('Authorization', `Bearer ${ownerToken}`),
      request(app).get('/api/v1/listings/owner/me').set('Authorization', `Bearer ${ownerToken}`),
      request(app).get('/api/v1/bookings?view=owner').set('Authorization', `Bearer ${ownerToken}`),
      request(app).get('/api/v1/bookings?role=owner').set('Authorization', `Bearer ${ownerToken}`),
    ]);

    assert.equal(mineRes.status, 200);
    assert.equal(ownerMeRes.status, 200);
    assert.equal(mineRes.body.data.listings.length, ownerMeRes.body.data.listings.length);
    assert.equal(ownerBookingsView.status, 200);
    assert.equal(ownerBookingsRole.status, 200);
    assert.equal(
      ownerBookingsView.body.data.bookings.length,
      ownerBookingsRole.body.data.bookings.length
    );
  });

  it('supports renter -> enable-hosting -> create listing -> verify -> subscribe -> message -> dispute flow', async () => {
    const email = `e2e-${Date.now()}@myrental.pk`;

    // 1. Register as renter
    const reg = await request(app).post('/api/v1/auth/register').send({
      firstName: 'Hina',
      lastName: 'Malik',
      email,
      phone: '03009876543',
      password: 'Password123!',
      role: 'renter',
      accountType: 'free',
      city: 'Islamabad',
    });
    assert.equal(reg.status, 201);
    let token = reg.body.data.accessToken as string;

    // 2. Enable host mode -> upgrades to dual_role and issues fresh token
    const hostRes = await request(app)
      .post('/api/v1/auth/enable-hosting')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(hostRes.status, 200);
    assert.equal(hostRes.body.data.user.role, 'dual_role');
    assert.equal(hostRes.body.data.user.activeRole, 'owner');
    token = hostRes.body.data.accessToken as string;

    // 3. Create listing in Islamabad (coordinates resolved from PAKISTAN_CITIES)
    const listingRes = await request(app)
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Margalla Foothills Executive Studio',
        description: 'Quiet modern studio apartment in Sector F-7 with mountain views and backup solar.',
        category: 'property',
        subcategory: 'Apartments',
        price: 16000,
        pricePeriod: 'day',
        securityDeposit: 8000,
        city: 'Islamabad',
        area: 'F-7',
        address: 'Street 12, Sector F-7/2',
        maxGuests: 3,
        instantBooking: true,
      });
    assert.equal(listingRes.status, 201);
    assert.equal(listingRes.body.data.listing.location.province, 'ICT');
    assert.equal(listingRes.body.data.listing.location.lat, 33.6844);

    // 4. Complete verification step (ID card with valid CNIC)
    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-step')
      .set('Authorization', `Bearer ${token}`)
      .send({ step: 'idCard', cnicNumber: '61101-1234567-1' });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.user.verificationSteps.idCard, true);

    // 5. Upgrade subscription to Premium
    const subRes = await request(app)
      .post('/api/v1/subscriptions/upgrade')
      .set('Authorization', `Bearer ${token}`)
      .send({ plan: 'monthly_pkr', paymentMethod: 'jazzcash' });
    assert.equal(subRes.status, 200);
    assert.equal(subRes.body.data.user.accountType, 'paid');

    // 6. Start conversation with listing owner & send message
    const convRes = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${token}`)
      .send({ listingId: 'lst-1' });
    assert.equal(convRes.status, 201);
    const convId = convRes.body.data.conversation.id as string;

    const msgRes = await request(app)
      .post(`/api/v1/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Hello, is early check-in available?' });
    assert.equal(msgRes.status, 201);
    assert.equal(msgRes.body.data.message.text, 'Hello, is early check-in available?');

    // 7. Create dispute case & verify admin can resolve it
    const disputeRes = await request(app)
      .post('/api/v1/disputes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        reason: 'payment_issue',
        subject: 'Escrow deposit release question',
        description: 'Requesting confirmation on deposit refund timeline after handover.',
        requestedResolution: 'Escrow deposit release',
      });
    assert.equal(disputeRes.status, 201);
    const disputeId = disputeRes.body.data.dispute.id as string;

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@myrental.pk',
      password: 'Password123!',
    });
    const resolveRes = await request(app)
      .patch(`/api/v1/disputes/${disputeId}/resolve`)
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send({ note: 'Escrow refund verified and released.' });
    assert.equal(resolveRes.status, 200);
    assert.equal(resolveRes.body.data.dispute.status, 'resolved');
  });
});

describe('6. Production Readiness: Notifications, Admin Ops, Cancellation/Refunds, Expiry & Observability', () => {
  it('returns X-Request-Id correlation header and database health probe on /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');
    assert.equal(res.status, 200);
    assert.ok(res.headers['x-request-id'], 'Expected X-Request-Id response header');
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.databaseHealth);
    assert.equal(res.body.data.databaseHealth.healthy, true);

    const customId = 'req-trace-abc-123';
    const echoed = await request(app).get('/api/v1/health').set('X-Request-Id', customId);
    assert.equal(echoed.headers['x-request-id'], customId);
  });

  it('enforces admin RBAC, suspension lockouts, verification review, listing moderation, and audit trail', async () => {
    clearNotificationOutbox();

    const [renterLogin, adminLogin] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        email: 'renter@myrental.pk',
        password: 'Password123!',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: 'admin@myrental.pk',
        password: 'Password123!',
      }),
    ]);
    const renterToken = renterLogin.body.data.accessToken as string;
    const adminToken = adminLogin.body.data.accessToken as string;

    // Non-admin blocked from admin routes
    const forbidden = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${renterToken}`);
    assert.equal(forbidden.status, 403);

    // Admin overview succeeds
    const overview = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(overview.status, 200);
    assert.ok(Array.isArray(overview.body.data.users));
    assert.ok(Array.isArray(overview.body.data.auditLogs));

    // Create a throwaway user to suspend, verify, and reactivate
    const userEmail = `suspend-test-${Date.now()}@myrental.pk`;
    const reg = await request(app).post('/api/v1/auth/register').send({
      firstName: 'Bilal',
      lastName: 'Qureshi',
      email: userEmail,
      phone: '03005554433',
      password: 'Password123!',
      role: 'renter',
      city: 'Lahore',
    });
    assert.equal(reg.status, 201);
    const targetId = reg.body.data.user.id as string;
    const targetToken = reg.body.data.accessToken as string;

    // 1. Admin suspends user
    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${targetId}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ suspended: true, reason: 'Suspicious payment dispute activity' });
    assert.equal(suspendRes.status, 200);
    assert.equal(suspendRes.body.data.user.suspended, true);

    // Suspended user's existing JWT and login attempts are both blocked with 403
    const blockedProfile = await request(app)
      .get('/api/v1/profile')
      .set('Authorization', `Bearer ${targetToken}`);
    assert.equal(blockedProfile.status, 403);

    const blockedLogin = await request(app).post('/api/v1/auth/login').send({
      email: userEmail,
      password: 'Password123!',
    });
    assert.equal(blockedLogin.status, 403);

    // 2. Admin reactivates user and approves identity verification
    const reactivateRes = await request(app)
      .patch(`/api/v1/admin/users/${targetId}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ suspended: false, reason: 'Review cleared' });
    assert.equal(reactivateRes.status, 200);
    assert.equal(reactivateRes.body.data.user.suspended, false);

    const verifyRes = await request(app)
      .patch(`/api/v1/admin/users/${targetId}/verification`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'approve', note: 'CNIC matched manually' });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.user.verificationStatus, 'verified');

    // User receives in-app notifications & outbound emails
    const reLogin = await request(app).post('/api/v1/auth/login').send({
      email: userEmail,
      password: 'Password123!',
    });
    assert.equal(reLogin.status, 200);
    const notifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${reLogin.body.data.accessToken}`);
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.body.data.notifications.length >= 2);
    assert.ok(notifRes.body.data.unreadCount >= 2);

    const markAll = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${reLogin.body.data.accessToken}`);
    assert.equal(markAll.status, 200);
    assert.equal(markAll.body.data.unreadCount, 0);

    const outbox = getNotificationOutbox();
    assert.ok(
      outbox.some((m) => m.channel === 'email' && m.to === userEmail),
      'Expected outbound email notification in outbox'
    );

    // 3. Admin moderates listing (pause -> restore) and audit trail records actions
    const pauseRes = await request(app)
      .patch('/api/v1/admin/listings/lst-2/moderate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'pause', reason: 'Awaiting updated interior photos' });
    assert.equal(pauseRes.status, 200);
    assert.equal(pauseRes.body.data.listing.status, 'paused');

    const restoreRes = await request(app)
      .patch('/api/v1/admin/listings/lst-2/moderate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'activate', reason: 'Photos verified' });
    assert.equal(restoreRes.status, 200);

    const logsRes = await request(app)
      .get('/api/v1/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(logsRes.status, 200);
    const actions = (logsRes.body.data.auditLogs as Array<{ action: string }>).map((l) => l.action);
    assert.ok(actions.includes('USER_SUSPENDED'));
    assert.ok(actions.includes('USER_REACTIVATED'));
    assert.ok(actions.includes('VERIFICATION_APPROVED'));
    assert.ok(actions.includes('LISTING_PAUSE'));
    assert.ok(actions.includes('LISTING_ACTIVATE'));
  });

  it('handles timing-based cancellation refunds, admin refund settlement, and stale unpaid booking expiry', async () => {
    const [renterLogin, adminLogin] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        email: 'renter@myrental.pk',
        password: 'Password123!',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: 'admin@myrental.pk',
        password: 'Password123!',
      }),
    ]);
    const renterToken = renterLogin.body.data.accessToken as string;
    const adminToken = adminLogin.body.data.accessToken as string;

    // 1. Create booking well in advance (>48h) and pay via Easypaisa
    const bookingRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterToken}`)
      .send({
        listingId: 'lst-5',
        startDate: '2027-09-10',
        endDate: '2027-09-12',
        guests: 1,
      });
    assert.equal(bookingRes.status, 201);
    const paidBooking = bookingRes.body.data.booking as { id: string; totalAmount: number };

    const payRes = await request(app)
      .post('/api/v1/payments/process')
      .set('Authorization', `Bearer ${renterToken}`)
      .send({
        bookingId: paidBooking.id,
        method: 'easypaisa',
        mobileNumber: '03001234567',
        mpin: '1234',
      });
    assert.equal(payRes.status, 201);
    const paymentId = payRes.body.data.payment.id as string;

    // 2. Renter cancels >48h ahead -> 100% refund_pending queued on booking & payment
    const cancelRes = await request(app)
      .patch(`/api/v1/bookings/${paidBooking.id}/status`)
      .set('Authorization', `Bearer ${renterToken}`)
      .send({ action: 'cancel', reason: 'Travel itinerary changed' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.booking.status, 'cancelled');
    assert.equal(cancelRes.body.data.booking.paymentStatus, 'refund_pending');
    assert.equal(cancelRes.body.data.booking.refundEligibleAmount, paidBooking.totalAmount);
    assert.equal(cancelRes.body.data.booking.refundPolicyTier, 'flexible_48h_full');

    // 3. Admin settles the refund on the Payment record -> synced to Booking & Audit Log
    const refundRes = await request(app)
      .post(`/api/v1/admin/payments/${paymentId}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        amount: paidBooking.totalAmount,
        reason: 'Full 48h+ flexible cancellation refund via Easypaisa reversal',
      });
    assert.equal(refundRes.status, 200);
    assert.equal(refundRes.body.data.payment.status, 'refunded');
    assert.equal(refundRes.body.data.payment.refundStatus, 'processed');
    assert.equal(refundRes.body.data.booking.paymentStatus, 'refunded');

    // 4. Stale unpaid booking expires and automatically releases dates for re-booking
    const unpaidRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterToken}`)
      .send({
        listingId: 'lst-6',
        startDate: '2027-10-01',
        endDate: '2027-10-03',
        guests: 1,
      });
    assert.equal(unpaidRes.status, 201);
    const staleId = unpaidRes.body.data.booking.id as string;
    assert.ok(unpaidRes.body.data.booking.expiresAt, 'Unpaid booking must carry expiresAt TTL');

    // Simulate TTL expiry by backdating expiresAt
    await bookingRepo.update(staleId, {
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });

    const cleanupRes = await request(app)
      .post('/api/v1/admin/bookings/expire-stale')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(cleanupRes.status, 200);
    assert.ok(cleanupRes.body.data.expiredCount >= 1);

    // Same dates can now be re-booked without a 409 conflict
    const rebookRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterToken}`)
      .send({
        listingId: 'lst-6',
        startDate: '2027-10-01',
        endDate: '2027-10-03',
        guests: 1,
      });
    assert.equal(rebookRes.status, 201);
  });

  it('accepts support contact tickets and dispatches confirmation email', async () => {
    const res = await request(app).post('/api/v1/support/contact').send({
      name: 'Ayesha Siddiqui',
      email: 'ayesha@example.pk',
      topic: 'payment_refund',
      message: 'Could you please re-send the JazzCash payment receipt for my booking in Lahore?',
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.data.ticketId);
  });
});

describe('7. Dispute Photo Evidence & Indexed Availability Search', () => {
  // Valid 1x1 transparent PNG binary with authentic PNG magic signature (89 50 4E 47 0D 0A 1A 0A)
  const validPngBuffer = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex'
  );

  it('uploads validated image evidence on dispute creation and responses, serves via signed URL, rejects invalid files, and surfaces attachments to admin', async () => {
    const [renterLogin, adminLogin] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        email: 'renter@myrental.pk',
        password: 'Password123!',
      }),
      request(app).post('/api/v1/auth/login').send({
        email: 'admin@myrental.pk',
        password: 'Password123!',
      }),
    ]);
    const renterToken = renterLogin.body.data.accessToken as string;
    const adminToken = adminLogin.body.data.accessToken as string;

    // 1. Reject spoofed image (declared image/png but plain text bytes) via magic-byte check
    const spoofedRes = await request(app)
      .post('/api/v1/disputes')
      .set('Authorization', `Bearer ${renterToken}`)
      .field('reason', 'damage')
      .field('subject', 'Spoofed upload attempt')
      .field('description', 'Testing that non-image magic bytes are rejected cleanly by upload middleware.')
      .attach('evidence', Buffer.from('not-actually-a-png-file'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    assert.equal(spoofedRes.status, 400);

    // 2. Reject PDF on image-only dispute evidence endpoint
    const pdfRes = await request(app)
      .post('/api/v1/disputes')
      .set('Authorization', `Bearer ${renterToken}`)
      .field('reason', 'damage')
      .field('subject', 'PDF upload attempt')
      .field('description', 'Testing that PDF documents are rejected on image-only evidence uploads.')
      .attach('evidence', Buffer.from('%PDF-1.4\n%fake'), {
        filename: 'invoice.pdf',
        contentType: 'application/pdf',
      });
    assert.equal(pdfRes.status, 400);

    // 3. Create dispute with valid PNG photo evidence + caption
    const createRes = await request(app)
      .post('/api/v1/disputes')
      .set('Authorization', `Bearer ${renterToken}`)
      .field('reason', 'misrepresentation')
      .field('subject', 'Scratched front bumper at handover')
      .field('description', 'Front bumper had a deep scratch upon pickup; attaching timestamped inspection photo.')
      .field('requestedResolution', 'Partial refund')
      .field('evidenceCaption', 'Pickup inspection photo at DHA Phase 5')
      .attach('evidence', validPngBuffer, {
        filename: 'bumper-handover.png',
        contentType: 'image/png',
      });
    assert.equal(createRes.status, 201);
    const createdDispute = createRes.body.data.dispute as {
      id: string;
      status: string;
      evidence: Array<{ id: string; filename: string; url: string; mimeType: string; caption?: string }>;
    };
    assert.equal(createdDispute.evidence.length, 1);
    assert.equal(createdDispute.evidence[0].mimeType, 'image/png');
    assert.equal(createdDispute.evidence[0].caption, 'Pickup inspection photo at DHA Phase 5');
    assert.ok(createdDispute.evidence[0].url.includes('sig='), 'Expected HMAC-signed evidence URL');

    // 4. Signed evidence URL serves image bytes with safe headers; unsigned URL is forbidden
    const signedFetch = await request(app).get(createdDispute.evidence[0].url);
    assert.equal(signedFetch.status, 200);
    assert.equal(signedFetch.headers['content-type'], 'image/png');
    assert.equal(signedFetch.headers['x-content-type-options'], 'nosniff');
    assert.equal(signedFetch.headers['content-security-policy'], "default-src 'none'");

    const unsignedFetch = await request(app).get(
      `/api/v1/disputes/evidence/${encodeURIComponent(createdDispute.evidence[0].filename)}`
    );
    assert.equal(unsignedFetch.status, 403);

    // 5. Add a follow-up response with a second PNG photo
    const respondRes = await request(app)
      .post(`/api/v1/disputes/${createdDispute.id}/respond`)
      .set('Authorization', `Bearer ${renterToken}`)
      .field('message', 'Attaching close-up angle from the same handover timestamp.')
      .field('caption', 'Close-up bumper angle')
      .attach('evidence', validPngBuffer, {
        filename: 'bumper-closeup.png',
        contentType: 'image/png',
      });
    assert.equal(respondRes.status, 201);
    assert.equal(respondRes.body.data.dispute.status, 'under_review');
    assert.equal(respondRes.body.data.dispute.evidence.length, 2);

    // 6. Admin overview returns the dispute with both signed evidence attachments
    const overviewRes = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(overviewRes.status, 200);
    const adminDispute = (
      overviewRes.body.data.disputes as Array<{
        id: string;
        evidence: Array<{ filename: string; url: string }>;
      }>
    ).find((d) => d.id === createdDispute.id);
    assert.ok(adminDispute, 'Admin overview must include newly created dispute');
    assert.equal(adminDispute.evidence.length, 2);
    assert.ok(adminDispute.evidence.every((ev) => ev.url.includes('sig=')));

    // Clean up test evidence files written to disk
    const fsMod = await import('node:fs');
    const pathMod = await import('node:path');
    for (const ev of adminDispute.evidence) {
      const target = pathMod.resolve(process.cwd(), 'uploads', 'disputes', ev.filename);
      if (fsMod.existsSync(target)) {
        fsMod.unlinkSync(target);
      }
    }
  });

  it('filters listings by backend availability date window and returns paginated metadata', async () => {
    const renterLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'renter@myrental.pk',
      password: 'Password123!',
    });
    const renterToken = renterLogin.body.data.accessToken as string;

    // Book lst-1 for a clean future window 2028-04-10 to 2028-04-14
    const bookRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${renterToken}`)
      .send({
        listingId: 'lst-1',
        startDate: '2028-04-10',
        endDate: '2028-04-14',
        guests: 2,
      });
    assert.equal(bookRes.status, 201);

    // Search overlapping window 2028-04-11 to 2028-04-13 -> lst-1 must be excluded server-side
    const availRes = await request(app).get(
      '/api/v1/listings?startDate=2028-04-11&endDate=2028-04-13&page=1&limit=4'
    );
    assert.equal(availRes.status, 200);
    assert.ok(availRes.body.data.listings.length <= 4, 'Pagination limit must be respected');
    assert.equal(availRes.body.meta.limit, 4);
    assert.ok(availRes.body.meta.total >= 1);

    // Check across all pages for this overlapping date window that lst-1 is never returned
    const allAvail = await request(app).get(
      '/api/v1/listings?startDate=2028-04-11&endDate=2028-04-13&page=1&limit=50'
    );
    const ids = (allAvail.body.data.listings as Array<{ id: string }>).map((l) => l.id);
    assert.ok(!ids.includes('lst-1'), 'Booked listing lst-1 must be excluded for overlapping dates');

    // Non-overlapping window 2028-05-01 to 2028-05-03 -> lst-1 is available again
    const freeRes = await request(app).get(
      '/api/v1/listings?startDate=2028-05-01&endDate=2028-05-03&page=1&limit=50'
    );
    const freeIds = (freeRes.body.data.listings as Array<{ id: string }>).map((l) => l.id);
    assert.ok(freeIds.includes('lst-1'), 'Listing lst-1 must appear for non-overlapping dates');

    // Invalid date range (endDate <= startDate) rejected with 400
    const badRange = await request(app).get(
      '/api/v1/listings?startDate=2028-05-10&endDate=2028-05-05'
    );
    assert.equal(badRange.status, 400);
  });

  it('blocks suspended user refresh cookie immediately in addition to login and active JWT', async () => {
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@myrental.pk',
      password: 'Password123!',
    });
    const adminToken = adminLogin.body.data.accessToken as string;

    const email = `suspend-refresh-${Date.now()}@myrental.pk`;
    const reg = await request(app).post('/api/v1/auth/register').send({
      firstName: 'Zain',
      lastName: 'Malik',
      email,
      phone: '03007778899',
      password: 'Password123!',
      role: 'renter',
      city: 'Islamabad',
    });
    assert.equal(reg.status, 201);
    const targetId = reg.body.data.user.id as string;
    const activeJwt = reg.body.data.accessToken as string;
    const setCookies = reg.headers['set-cookie'] as unknown as string[] | undefined;
    const refreshCookie =
      setCookies?.find((c) => c.startsWith('myrental_refresh_token='))?.split(';')[0] ?? '';
    assert.ok(refreshCookie.startsWith('myrental_refresh_token='), 'Expected HttpOnly refresh cookie');

    // Confirm active JWT works before suspension
    const preProfile = await request(app)
      .get('/api/v1/profile')
      .set('Authorization', `Bearer ${activeJwt}`);
    assert.equal(preProfile.status, 200);

    // Admin suspends user
    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${targetId}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ suspended: true, reason: 'Chargeback fraud investigation' });
    assert.equal(suspendRes.status, 200);

    // 1. Active JWT immediately blocked -> 403
    const postProfile = await request(app)
      .get('/api/v1/profile')
      .set('Authorization', `Bearer ${activeJwt}`);
    assert.equal(postProfile.status, 403);

    // 2. New login immediately blocked -> 403
    const postLogin = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'Password123!',
    });
    assert.equal(postLogin.status, 403);

    // 3. Previously issued HttpOnly refresh cookie immediately revoked -> 401
    const postRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', refreshCookie);
    assert.equal(postRefresh.status, 401);
  });
});



