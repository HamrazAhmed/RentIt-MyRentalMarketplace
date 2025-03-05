import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Calendar, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import { calculateBookingPrice, formatCurrency } from '../../shared/pricing';
import type { BookingDTO, ListingDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `bk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function BookingPage() {
  const { listingId } = useParams<{ listingId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [listing, setListing] = useState<ListingDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [startDate, setStartDate] = useState(
    searchParams.get('startDate') || new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(
    searchParams.get('endDate') || new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10)
  );
  const [guests, setGuests] = useState(Number(searchParams.get('guests')) || 1);
  const [specialRequests, setSpecialRequests] = useState('');

  // Stable key per unique booking attempt to prevent double-submit duplicates
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());
  useEffect(() => {
    idempotencyKeyRef.current = createIdempotencyKey();
  }, [listingId, startDate, endDate, guests]);

  const loadListing = () => {
    if (!listingId) return;
    setLoading(true);
    setError(null);
    apiRequest<{ listing: ListingDTO }>(`/api/v1/listings/${listingId}`)
      .then((res) => setListing(res.listing))
      .catch((err) => {
        setListing(null);
        setError(err instanceof Error ? err.message : 'Unable to load listing details.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadListing();
  }, [listingId]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 space-y-4">
        <div className="h-8 w-64 rounded-xl bg-stone-200/70 animate-pulse" />
        <div className="h-72 rounded-2xl bg-stone-200/70 animate-pulse" />
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
        <p className="text-lg font-semibold text-stone-900">
          {error || 'Listing unavailable.'}
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={loadListing}
            className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
          >
            Try Again
          </button>
          <Link
            to="/search"
            className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Return to Search
          </Link>
        </div>
      </div>
    );
  }

  const pricing = calculateBookingPrice({
    unitPrice: listing.price,
    startDate,
    endDate,
    period: listing.pricePeriod,
    securityDeposit: listing.securityDeposit,
  });

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate(`/login?redirect=/booking/${listing.id}`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ booking: BookingDTO }>('/api/v1/bookings', {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          listingId: listing.id,
          startDate,
          endDate,
          guests,
          specialRequests,
        }),
      });
      showToast('Booking created! Proceeding to secure checkout.', 'success');
      navigate(`/payment/${res.booking.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create booking.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to={`/listing/${listing.id}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900 mb-6"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to listing
      </Link>

      <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 mb-8">
        Confirm Your Reservation
      </h1>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form onSubmit={handleConfirmBooking} className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#FF385C]" />
              Rental Schedule
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="bk-start" className="block text-xs font-semibold text-stone-600 mb-1">
                  Start Date
                </label>
                <input
                  id="bk-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="bk-end" className="block text-xs font-semibold text-stone-600 mb-1">
                  End Date
                </label>
                <input
                  id="bk-end"
                  type="date"
                  required
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="bk-guests" className="block text-xs font-semibold text-stone-600 mb-1">
                Guests / Quantity
              </label>
              <input
                id="bk-guests"
                type="number"
                min={1}
                max={listing.maxGuests || 20}
                value={guests}
                onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
            <label htmlFor="bk-notes" className="block text-base font-bold text-stone-900">
              Message to Host (Optional)
            </label>
            <textarea
              id="bk-notes"
              rows={3}
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              placeholder="Share arrival time, handover location preference, or special requirements..."
              className="w-full rounded-xl border border-stone-300 p-3.5 text-sm focus:border-stone-900 focus:outline-none"
            />
          </div>

          <div className="rounded-2xl border border-stone-200 bg-stone-50 p-5 flex items-start gap-3 text-xs text-stone-600">
            <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Your security deposit is protected in MyRental Escrow and automatically refunded
              after undamaged handover confirmation.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting || pricing.durationUnits <= 0}
            className="w-full rounded-xl bg-[#FF385C] py-3.5 text-sm font-semibold text-white hover:bg-[#E31C5F] disabled:opacity-50"
          >
            {submitting ? 'Creating Reservation...' : 'Continue to Payment'}
          </button>
        </form>

        <aside className="lg:col-span-5">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-5">
            <div className="flex gap-4 border-b border-stone-100 pb-5">
              <img
                src={listing.images[0]}
                alt={listing.title}
                className="h-20 w-24 rounded-xl object-cover shrink-0"
              />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  {listing.location.city} · {listing.subcategory}
                </p>
                <h3 className="mt-0.5 text-sm font-bold text-stone-900 line-clamp-2">
                  {listing.title}
                </h3>
                <p className="mt-1 text-xs text-stone-500">Host: {listing.ownerName}</p>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>
                  {formatCurrency(pricing.unitPrice, listing.currency)} × {pricing.durationUnits}{' '}
                  {listing.pricePeriod}(s)
                </span>
                <span className="font-mono tabular-nums text-stone-900">
                  {formatCurrency(pricing.subtotal, listing.currency)}
                </span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Service & Escrow Fee (5%)</span>
                <span className="font-mono tabular-nums text-stone-900">
                  {formatCurrency(pricing.serviceFee, listing.currency)}
                </span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Refundable Deposit</span>
                <span className="font-mono tabular-nums text-stone-900">
                  {formatCurrency(pricing.securityDeposit, listing.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-3 text-base font-bold text-stone-900">
                <span>Total Payable</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(pricing.totalAmount, listing.currency)}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
