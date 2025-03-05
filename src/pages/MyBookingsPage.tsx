import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, Clock, CreditCard, RotateCcw, Star, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { calculateCancellationRefund, formatCurrency } from '../../shared/pricing';
import type { BookingDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function MyBookingsPage() {
  const { user } = useAuth();
  const { showToast, confirmAction } = useToast();

  const [tab, setTab] = useState<'renter' | 'owner'>(
    user?.activeRole === 'owner' ? 'owner' : 'renter'
  );
  const syncedRoleRef = useRef(false);
  const [bookings, setBookings] = useState<BookingDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cancelModalBooking, setCancelModalBooking] = useState<BookingDTO | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const [reviewModalBooking, setReviewModalBooking] = useState<BookingDTO | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Sync initial tab once user session restores asynchronously
  useEffect(() => {
    if (user && !syncedRoleRef.current) {
      syncedRoleRef.current = true;
      if (user.activeRole === 'owner') {
        setTab('owner');
      }
    }
  }, [user]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReviewModalBooking(null);
        setCancelModalBooking(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadBookings = () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    apiRequest<{ bookings: BookingDTO[] }>(`/api/v1/bookings?view=${tab}`)
      .then((res) => setBookings(res.bookings))
      .catch((err) => {
        setBookings([]);
        setError(err instanceof Error ? err.message : 'Unable to load bookings right now.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBookings();
  }, [user?.id, tab]);

  const handleAction = async (booking: BookingDTO, action: 'accept' | 'decline' | 'complete') => {
    if (action === 'decline') {
      const ok = await confirmAction({
        title: `Decline booking #${booking.id}?`,
        message: 'This notifies the renter immediately and frees these dates on your calendar.',
        confirmLabel: 'Decline Request',
        destructive: true,
      });
      if (!ok) return;
    }

    try {
      const res = await apiRequest<{ booking: BookingDTO }>(`/api/v1/bookings/${booking.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? res.booking : b)));
      showToast(`Booking updated to ${res.booking.status}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalBooking) return;
    setSubmittingCancel(true);
    try {
      const res = await apiRequest<{ booking: BookingDTO }>(`/api/v1/bookings/${cancelModalBooking.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'cancel', reason: cancelReason.trim() || undefined }),
      });
      setBookings((prev) => prev.map((b) => (b.id === cancelModalBooking.id ? res.booking : b)));
      setCancelModalBooking(null);
      setCancelReason('');
      showToast(
        res.booking.paymentStatus === 'refund_pending'
          ? 'Booking cancelled and eligible refund queued.'
          : 'Booking cancelled and dates released.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancellation failed.', 'error');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalBooking) return;
    try {
      await apiRequest('/api/v1/reviews', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: reviewModalBooking.id,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      setBookings((prev) =>
        prev.map((b) => (b.id === reviewModalBooking.id ? { ...b, hasReview: true } : b))
      );
      setReviewModalBooking(null);
      setReviewComment('');
      showToast('Thank you! Your verified review has been published.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not post review.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-stone-900">Sign in to view your bookings.</p>
        <Link
          to="/login?redirect=/my-bookings"
          className="mt-4 inline-block rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white"
        >
          Log in
        </Link>
      </div>
    );
  }

  const cancelPreview = cancelModalBooking
    ? calculateCancellationRefund({
        startDate: cancelModalBooking.startDate,
        cancelledBy: cancelModalBooking.ownerId === user.id ? 'owner' : 'renter',
        subtotal: cancelModalBooking.subtotal,
        serviceFee: cancelModalBooking.serviceFee,
        securityDeposit: cancelModalBooking.securityDeposit,
        totalAmount: cancelModalBooking.totalAmount,
        paymentStatus: cancelModalBooking.paymentStatus,
      })
    : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">Bookings</h1>
          <p className="mt-1 text-sm text-stone-600">
            Track upcoming rentals, escrow payments, host approvals, refunds, and verified reviews.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Booking perspective"
          className="inline-flex rounded-xl border border-stone-200 bg-white p-1"
        >
          <button
            role="tab"
            type="button"
            aria-selected={tab === 'renter'}
            onClick={() => setTab('renter')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'renter' ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            As Renter
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={tab === 'owner'}
            onClick={() => setTab('owner')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'owner' ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Host Requests
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-32 rounded-2xl bg-stone-200/70 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-6 py-12 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="text-sm font-semibold text-stone-900">{error}</p>
          <button
            type="button"
            onClick={loadBookings}
            className="rounded-xl bg-stone-900 px-5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
          >
            Retry
          </button>
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white px-6 py-16 text-center">
          <p className="text-lg font-bold text-stone-900">
            No {tab === 'owner' ? 'host booking requests' : 'bookings'} yet
          </p>
          <p className="mt-1 text-sm text-stone-600">
            {tab === 'owner'
              ? 'Incoming reservations for your listings will appear here.'
              : 'Browse verified listings across Pakistan to make your first reservation.'}
          </p>
          <Link
            to="/search"
            className="mt-5 inline-block rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white"
          >
            Explore Marketplace
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl border border-stone-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
            >
              <div className="flex items-start gap-4 min-w-0">
                <img
                  src={b.listingImage}
                  alt={b.listingTitle}
                  className="h-20 w-28 rounded-xl object-cover shrink-0 bg-stone-100"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <span className="font-mono text-stone-500">#{b.id}</span>
                    <span>·</span>
                    <span
                      className={
                        b.status === 'confirmed' || b.status === 'completed'
                          ? 'text-emerald-700'
                          : b.status === 'pending'
                          ? 'text-amber-700'
                          : 'text-rose-600'
                      }
                    >
                      {b.status.toUpperCase()}
                    </span>
                    <span>·</span>
                    <span className="text-stone-600">
                      Payment: {b.paymentStatus.replace(/_/g, ' ').toUpperCase()}
                    </span>
                  </div>
                  <Link
                    to={`/listing/${b.listingId}`}
                    className="mt-1 block text-base font-bold text-stone-900 hover:text-[#FF385C] truncate"
                  >
                    {b.listingTitle}
                  </Link>
                  <p className="mt-1 text-xs text-stone-500">
                    {b.startDate} → {b.endDate} ({b.durationUnits} {b.pricePeriod}(s)) ·{' '}
                    {tab === 'owner' ? `Renter: ${b.renterName}` : `Host: ${b.ownerName}`}
                  </p>
                  {b.expiresAt &&
                    ['pending', 'confirmed'].includes(b.status) &&
                    ['pending', 'failed'].includes(b.paymentStatus) && (
                      <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Complete payment before {new Date(b.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} or dates release automatically
                      </p>
                    )}
                  {b.status === 'cancelled' && typeof b.refundEligibleAmount === 'number' && b.refundEligibleAmount > 0 && (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-700">
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Eligible Refund: {formatCurrency(b.refundEligibleAmount, b.currency)} ({b.paymentStatus.replace(/_/g, ' ')})
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div className="text-end me-2">
                  <p className="font-mono text-base font-bold text-stone-900 tabular-nums">
                    {formatCurrency(b.totalAmount, b.currency)}
                  </p>
                  <p className="text-[11px] text-stone-500">incl. deposit & fee</p>
                </div>

                {tab === 'renter' &&
                  ['pending', 'failed'].includes(b.paymentStatus) &&
                  !['cancelled', 'declined', 'expired'].includes(b.status) && (
                    <Link
                      to={`/payment/${b.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF385C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E31C5F]"
                    >
                      <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                      {b.paymentStatus === 'failed' ? 'Retry Payment' : 'Pay Now'}
                    </Link>
                  )}

                {tab === 'owner' && b.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAction(b, 'accept')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction(b, 'decline')}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Decline
                    </button>
                  </>
                )}

                {tab === 'owner' && b.status === 'confirmed' && (
                  <button
                    type="button"
                    onClick={() => handleAction(b, 'complete')}
                    className="rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
                  >
                    Mark Completed
                  </button>
                )}

                {tab === 'renter' && b.status === 'completed' && !b.hasReview && (
                  <button
                    type="button"
                    onClick={() => setReviewModalBooking(b)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    <Star className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    Write Review
                  </button>
                )}

                {['pending', 'confirmed'].includes(b.status) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelModalBooking(b);
                      setCancelReason('');
                    }}
                    className="rounded-lg border border-stone-200 px-3 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Cancellation & Refund Eligibility Modal */}
      {cancelModalBooking && cancelPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-booking-title"
        >
          <form
            onSubmit={handleConfirmCancel}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-stone-200 space-y-4"
          >
            <h3 id="cancel-booking-title" className="text-lg font-bold text-stone-900">
              Cancel Booking #{cancelModalBooking.id}
            </h3>
            <p className="text-xs text-stone-600">{cancelModalBooking.listingTitle}</p>

            <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-1.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-stone-900">
                <span>Eligible Refund</span>
                <span className="font-mono text-emerald-700">
                  {formatCurrency(cancelPreview.eligibleAmount, cancelModalBooking.currency)}
                </span>
              </div>
              <p className="text-stone-600 leading-relaxed">{cancelPreview.summary}</p>
              <Link
                to="/refund-policy"
                className="inline-block font-semibold text-[#FF385C] hover:underline pt-1"
              >
                View full Refund & Cancellation Policy
              </Link>
            </div>

            <div>
              <label htmlFor="cancel-reason" className="block text-xs font-semibold text-stone-700 mb-1">
                Cancellation Reason (optional)
              </label>
              <textarea
                id="cancel-reason"
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Share a brief note for the other party..."
                className="w-full rounded-xl border border-stone-300 p-3 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalBooking(null)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700"
              >
                Keep Booking
              </button>
              <button
                type="submit"
                disabled={submittingCancel}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {submittingCancel ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Review Modal */}
      {reviewModalBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
        >
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-stone-200 space-y-4"
          >
            <h3 id="review-modal-title" className="text-lg font-bold text-stone-900">
              Review &ldquo;{reviewModalBooking.listingTitle}&rdquo;
            </h3>
            <fieldset>
              <legend className="block text-xs font-semibold text-stone-700 mb-2">Rating</legend>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`Rate ${star} out of 5 stars`}
                    aria-pressed={reviewRating === star}
                    onClick={() => setReviewRating(star)}
                    className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${
                      reviewRating >= star
                        ? 'border-amber-400 bg-amber-50 text-amber-700'
                        : 'border-stone-200 text-stone-400'
                    }`}
                  >
                    {star} ★
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="rev-comment" className="block text-xs font-semibold text-stone-700 mb-1">
                Your Experience
              </label>
              <textarea
                id="rev-comment"
                rows={4}
                required
                minLength={10}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share accuracy, cleanliness, and handover experience..."
                className="w-full rounded-xl border border-stone-300 p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewModalBooking(null)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#FF385C] px-4 py-2 text-xs font-semibold text-white"
              >
                Publish Review
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
