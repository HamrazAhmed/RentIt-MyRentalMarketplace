import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCategorySubcategory, isValidCategory, CATEGORIES } from './categories';
import {
  calculateBookingPrice,
  calculateCancellationRefund,
  calculateDurationUnits,
  hasDateOverlap,
  validateLuhnCardNumber,
  validatePakistanMobile,
} from './pricing';
import { hasPermission, shouldShowAds, getListingDurationDays } from './rbac';

test('all 8 categories are defined and validate their subcategories strictly', () => {
  assert.equal(CATEGORIES.length, 8);
  assert.equal(isValidCategory('property'), true);
  assert.equal(isValidCategory('spaceships'), false);

  assert.equal(validateCategorySubcategory('property', 'Apartments').valid, true);
  assert.equal(validateCategorySubcategory('vehicles', 'Cars').valid, true);
  assert.equal(validateCategorySubcategory('property', 'Cars').valid, false);
  assert.equal(validateCategorySubcategory('boat', 'Helicopter Services').valid, false);
});

test('booking pricing calculates duration, 5% service fee, and deposit accurately', () => {
  assert.equal(calculateDurationUnits('2026-12-01', '2026-12-04', 'day'), 3);
  assert.equal(calculateDurationUnits('2026-12-04', '2026-12-01', 'day'), 0);

  const breakdown = calculateBookingPrice({
    unitPrice: 20000,
    startDate: '2026-12-01',
    endDate: '2026-12-04',
    period: 'day',
    securityDeposit: 15000,
  });

  assert.equal(breakdown.durationUnits, 3);
  assert.equal(breakdown.subtotal, 60000);
  assert.equal(breakdown.serviceFee, 3000);
  assert.equal(breakdown.securityDeposit, 15000);
  assert.equal(breakdown.totalAmount, 78000);
});

test('cancellation refund calculator enforces all 5 timing and actor tiers', () => {
  const baseBooking = {
    startDate: '2027-08-10',
    subtotal: 60000,
    serviceFee: 3000,
    securityDeposit: 15000,
    totalAmount: 78000,
    paymentStatus: 'completed',
  };

  // 1. Unpaid booking releases hold with 0 refund
  const unpaid = calculateCancellationRefund({
    ...baseBooking,
    paymentStatus: 'pending',
    cancelledBy: 'renter',
    cancelledAtIso: '2027-08-01T10:00:00Z',
  });
  assert.equal(unpaid.tier, 'unpaid_release');
  assert.equal(unpaid.eligibleAmount, 0);

  // 2. Host cancellation grants 100% refund regardless of timing
  const hostCancel = calculateCancellationRefund({
    ...baseBooking,
    cancelledBy: 'owner',
    cancelledAtIso: '2027-08-09T20:00:00Z',
  });
  assert.equal(hostCancel.tier, 'host_cancelled_full');
  assert.equal(hostCancel.eligibleAmount, 78000);

  // 3. Renter >= 48 hours before start -> 100% full refund
  const earlyRenter = calculateCancellationRefund({
    ...baseBooking,
    cancelledBy: 'renter',
    cancelledAtIso: '2027-08-05T00:00:00Z',
  });
  assert.equal(earlyRenter.tier, 'flexible_48h_full');
  assert.equal(earlyRenter.eligibleAmount, 78000);

  // 4. Renter 24-48 hours before start -> 50% subtotal + 100% deposit
  const moderateRenter = calculateCancellationRefund({
    ...baseBooking,
    cancelledBy: 'renter',
    cancelledAtIso: '2027-08-08T12:00:00Z',
  });
  assert.equal(moderateRenter.tier, 'moderate_24h_partial');
  assert.equal(moderateRenter.eligibleAmount, 45000);

  // 5. Renter < 24 hours before start -> security deposit only
  const lateRenter = calculateCancellationRefund({
    ...baseBooking,
    cancelledBy: 'renter',
    cancelledAtIso: '2027-08-09T18:00:00Z',
  });
  assert.equal(lateRenter.tier, 'late_deposit_only');
  assert.equal(lateRenter.eligibleAmount, 15000);
});

test('date overlap detection catches overlapping ranges and allows adjacent bookings', () => {
  assert.equal(hasDateOverlap('2026-12-01', '2026-12-05', '2026-12-03', '2026-12-07'), true);
  assert.equal(hasDateOverlap('2026-12-01', '2026-12-05', '2026-12-05', '2026-12-08'), false);
  assert.equal(hasDateOverlap('2026-12-10', '2026-12-12', '2026-12-01', '2026-12-05'), false);
});

test('payment Luhn card validator and Pakistani mobile validator work correctly', () => {
  assert.equal(validateLuhnCardNumber('4242 4242 4242 4242'), true);
  assert.equal(validateLuhnCardNumber('4242 4242 4242 4243'), false);
  assert.equal(validateLuhnCardNumber('1234'), false);

  assert.equal(validatePakistanMobile('03001234567'), true);
  assert.equal(validatePakistanMobile('+92 321 9876543'), true);
  assert.equal(validatePakistanMobile('12345'), false);
});

test('RBAC permissions and free vs paid account tier rules behave as specified', () => {
  assert.equal(hasPermission('guest', 'browseListings'), true);
  assert.equal(hasPermission('guest', 'createListing'), false);
  assert.equal(hasPermission('renter', 'createBooking'), true);
  assert.equal(hasPermission('renter', 'createListing'), false);
  assert.equal(hasPermission('owner', 'createListing'), true);
  assert.equal(hasPermission('dual_role', 'switchRole'), true);
  assert.equal(hasPermission('admin', 'accessAdminDashboard'), true);

  assert.equal(shouldShowAds('free'), true);
  assert.equal(shouldShowAds('paid'), false);
  assert.equal(getListingDurationDays('free'), 2);
  assert.equal(getListingDurationDays('paid'), 30);
});
