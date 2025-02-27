import type { PricePeriod } from './types';

export const SERVICE_FEE_RATE = 0.05; // 5% platform service fee

export interface BookingPriceBreakdown {
  durationUnits: number;
  unitPrice: number;
  subtotal: number;
  serviceFee: number;
  securityDeposit: number;
  totalAmount: number;
}

export function calculateDurationUnits(
  startDateIso: string,
  endDateIso: string,
  period: PricePeriod
): number {
  const start = new Date(startDateIso).getTime();
  const end = new Date(endDateIso).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return 0;
  }
  const diffMs = end - start;
  const diffHours = diffMs / (1000 * 60 * 60);
  const diffDays = diffMs / (1000 * 60 * 60 * 24);

  switch (period) {
    case 'hour':
      return Math.max(1, Math.ceil(diffHours));
    case 'day':
      return Math.max(1, Math.ceil(diffDays));
    case 'week':
      return Math.max(1, Math.ceil(diffDays / 7));
    case 'month':
      return Math.max(1, Math.ceil(diffDays / 30));
    default:
      return Math.max(1, Math.ceil(diffDays));
  }
}

export function calculateBookingPrice(params: {
  unitPrice: number;
  startDate: string;
  endDate: string;
  period: PricePeriod;
  securityDeposit?: number;
}): BookingPriceBreakdown {
  const durationUnits = calculateDurationUnits(
    params.startDate,
    params.endDate,
    params.period
  );
  if (durationUnits <= 0) {
    return {
      durationUnits: 0,
      unitPrice: params.unitPrice,
      subtotal: 0,
      serviceFee: 0,
      securityDeposit: params.securityDeposit ?? 0,
      totalAmount: 0,
    };
  }
  const subtotal = Math.round(params.unitPrice * durationUnits);
  const serviceFee = Math.round(subtotal * SERVICE_FEE_RATE);
  const securityDeposit = Math.max(0, Math.round(params.securityDeposit ?? 0));
  const totalAmount = subtotal + serviceFee + securityDeposit;

  return {
    durationUnits,
    unitPrice: params.unitPrice,
    subtotal,
    serviceFee,
    securityDeposit,
    totalAmount,
  };
}

export function hasDateOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const a1 = new Date(startA).getTime();
  const a2 = new Date(endA).getTime();
  const b1 = new Date(startB).getTime();
  const b2 = new Date(endB).getTime();
  if (![a1, a2, b1, b2].every(Number.isFinite)) return false;
  return a1 < b2 && b1 < a2;
}

export function validateLuhnCardNumber(rawNumber: string): boolean {
  const digits = rawNumber.replace(/[\s-]+/g, '');
  if (!/^\d{13,19}$/.test(digits)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function validatePakistanMobile(rawPhone: string): boolean {
  const cleaned = rawPhone.replace(/[\s-]+/g, '');
  return /^(\+92|92|0)?3\d{9}$/.test(cleaned);
}

export function formatCurrency(amount: number, currency: 'PKR' | 'USD' = 'PKR'): string {
  const formatted = new Intl.NumberFormat('en-PK', {
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
  return currency === 'USD' ? `$${formatted}` : `Rs. ${formatted}`;
}

export type RefundPolicyTier =
  | 'unpaid_release'
  | 'host_cancelled_full'
  | 'flexible_48h_full'
  | 'moderate_24h_partial'
  | 'late_deposit_only';

export interface RefundCalculation {
  eligibleAmount: number;
  retainedAmount: number;
  refundPercentOfTotal: number;
  tier: RefundPolicyTier;
  summary: string;
}

/**
 * Computes transparent cancellation refund eligibility based on who cancels
 * and how many hours remain before the booking start date (00:00 UTC of startDate).
 *
 * Rules:
 * - Unpaid bookings: Rs. 0 refund required; dates released immediately.
 * - Host or Admin cancellation: 100% full refund (rental subtotal + service fee + security deposit).
 * - Renter >= 48 hours before start: 100% full refund (subtotal + service fee + security deposit).
 * - Renter 24 to <48 hours before start: 50% of rental subtotal + 100% of security deposit (service fee retained).
 * - Renter < 24 hours before start: 100% of security deposit only (rental subtotal & service fee non-refundable).
 */
export function calculateCancellationRefund(params: {
  startDate: string;
  cancelledBy: 'renter' | 'owner' | 'admin' | 'system';
  subtotal: number;
  serviceFee: number;
  securityDeposit: number;
  totalAmount: number;
  paymentStatus: string;
  cancelledAtIso?: string;
}): RefundCalculation {
  if (params.paymentStatus !== 'completed') {
    return {
      eligibleAmount: 0,
      retainedAmount: 0,
      refundPercentOfTotal: 0,
      tier: 'unpaid_release',
      summary: 'No payment was settled yet. Your reservation is cancelled and dates are released immediately.',
    };
  }

  const total = Math.max(0, Math.round(params.totalAmount));
  const deposit = Math.max(0, Math.round(params.securityDeposit));
  const subtotal = Math.max(0, Math.round(params.subtotal));

  if (params.cancelledBy === 'owner' || params.cancelledBy === 'admin') {
    return {
      eligibleAmount: total,
      retainedAmount: 0,
      refundPercentOfTotal: 100,
      tier: 'host_cancelled_full',
      summary: 'Host/platform cancellation qualifies for a 100% full refund including service fee and security deposit.',
    };
  }

  const startMs = new Date(`${params.startDate}T00:00:00.000Z`).getTime();
  const nowMs = params.cancelledAtIso ? new Date(params.cancelledAtIso).getTime() : Date.now();
  const hoursUntilStart = Number.isFinite(startMs) && Number.isFinite(nowMs)
    ? (startMs - nowMs) / (1000 * 60 * 60)
    : 0;

  if (hoursUntilStart >= 48) {
    return {
      eligibleAmount: total,
      retainedAmount: 0,
      refundPercentOfTotal: 100,
      tier: 'flexible_48h_full',
      summary: 'Cancelled 48+ hours before start: eligible for a 100% full refund of rental, fee, and deposit.',
    };
  }

  if (hoursUntilStart >= 24) {
    const eligible = Math.min(total, Math.round(subtotal * 0.5) + deposit);
    const retained = Math.max(0, total - eligible);
    return {
      eligibleAmount: eligible,
      retainedAmount: retained,
      refundPercentOfTotal: total > 0 ? Math.round((eligible / total) * 100) : 0,
      tier: 'moderate_24h_partial',
      summary: 'Cancelled 24–48 hours before start: eligible for 50% of rental subtotal plus 100% of security deposit.',
    };
  }

  const eligible = Math.min(total, deposit);
  const retained = Math.max(0, total - eligible);
  return {
    eligibleAmount: eligible,
    retainedAmount: retained,
    refundPercentOfTotal: total > 0 ? Math.round((eligible / total) * 100) : 0,
    tier: 'late_deposit_only',
    summary: 'Cancelled within 24 hours of start: security deposit is 100% refunded; rental fee is non-refundable.',
  };
}

