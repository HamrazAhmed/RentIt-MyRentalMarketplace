import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Star,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { CATEGORY_MAP } from '../../shared/categories';
import { calculateBookingPrice, formatCurrency, hasDateOverlap } from '../../shared/pricing';
import type { ListingDTO, ReviewDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface ListingDetailResponse {
  listing: ListingDTO;
  reviews: ReviewDTO[];
  bookedRanges: Array<{ startDate: string; endDate: string }>;
  ownerStats: {
    totalListings: number;
    responseRate: string;
    responseTime: string;
  };
}

export function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<ListingDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const fourDaysLater = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(tomorrow);
  const [endDate, setEndDate] = useState(fourDaysLater);
  const [guests, setGuests] = useState(1);

  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError(null);
    apiRequest<ListingDetailResponse>(`/api/v1/listings/${id}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) {
          setData(null);
          setError(err instanceof Error ? err.message : 'Unable to load listing details.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, reloadTick]);

  const pricing = useMemo(() => {
    if (!data) return null;
    return calculateBookingPrice({
      unitPrice: data.listing.price,
      startDate,
      endDate,
      period: data.listing.pricePeriod,
      securityDeposit: data.listing.securityDeposit,
    });
  }, [data, startDate, endDate]);

  const dateConflict = useMemo(() => {
    if (!data || !startDate || !endDate) return false;
    return (data.bookedRanges ?? []).some((r) =>
      hasDateOverlap(startDate, endDate, r.startDate, r.endDate)
    );
  }, [data, startDate, endDate]);

  const handleReserve = (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    if (!user) {
      showToast('Please sign in to reserve this listing.', 'info');
      navigate(`/login?redirect=/listing/${data.listing.id}`);
      return;
    }
    if (user.id === data.listing.ownerId) {
      showToast('You cannot book your own listing.', 'error');
      return;
    }
    if (!pricing || pricing.durationUnits <= 0) {
      showToast('End date must be after start date.', 'error');
      return;
    }
    if (dateConflict) {
      showToast('Those dates are already reserved. Please select different dates.', 'error');
      return;
    }
    const qs = new URLSearchParams({
      startDate,
      endDate,
      guests: String(guests),
    });
    navigate(`/booking/${data.listing.id}?${qs.toString()}`);
  };

  const handleMessageOwner = async () => {
    if (!data) return;
    if (!user) {
      showToast('Sign in to message the host.', 'info');
      navigate(`/login?redirect=/listing/${data.listing.id}`);
      return;
    }
    try {
      const res = await apiRequest<{ conversation: { id: string } }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ listingId: data.listing.id }),
      });
      navigate(`/messages?conversationId=${res.conversation.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start conversation.', 'error');
    }
  };

  const handleOwnerReply = async (reviewId: string) => {
    if (!replyText.trim()) return;
    try {
      const res = await apiRequest<{ review: ReviewDTO }>(`/api/reviews/${reviewId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ text: replyText }),
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              reviews: prev.reviews.map((r) => (r.id === reviewId ? res.review : r)),
            }
          : prev
      );
      setReplyTargetId(null);
      setReplyText('');
      showToast('Host response posted.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to respond.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-96 rounded-2xl bg-stone-200/70 animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-stone-900">
          {error || 'Listing not found'}
        </h1>
        <p className="text-sm text-stone-600">
          This listing may have been removed, paused by its owner, or failed to load.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
          >
            Try Again
          </button>
          <Link
            to="/search"
            className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Back to Marketplace
          </Link>
        </div>
      </div>
    );
  }

  const { listing, reviews, ownerStats } = data;
  const catDef = CATEGORY_MAP[listing.category];
  const images = listing.images.length > 0 ? listing.images : [catDef.image];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-5 flex items-center justify-between gap-4">
        <Link
          to="/search"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to search
        </Link>
        <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
          {catDef.name} · {listing.subcategory}
        </div>
      </div>

      {/* Main 2-Column Contiguous PDP Layout */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left Column: Gallery, Details, Specs, Reviews */}
        <div className="lg:col-span-8 space-y-8">
          {/* Gallery */}
          <div className="space-y-3">
            <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl bg-stone-100 border border-stone-200">
              <img
                src={images[activeImageIdx] || images[0]}
                alt={listing.title}
                className="h-full w-full object-cover"
              />
            </div>
            {images.length > 1 && (
              <div className="flex gap-3 overflow-x-auto">
                {images.map((img, idx) => (
                  <button
                    key={img + idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`h-20 w-28 shrink-0 overflow-hidden rounded-xl border-2 ${
                      idx === activeImageIdx ? 'border-[#FF385C]' : 'border-transparent opacity-75'
                    }`}
                  >
                    <img src={img} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Title & Metadata */}
          <div className="border-b border-stone-200 pb-6">
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-stone-600">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-stone-400" />
                {listing.location.address}, {listing.location.city}
              </span>
              {listing.reviewCount > 0 && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-stone-900">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {listing.rating.toFixed(1)} ({listing.reviewCount} reviews)
                  </span>
                </>
              )}
              {listing.instantBooking && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#FF385C]">
                    <Zap className="h-3.5 w-3.5" />
                    Instant Confirmation
                  </span>
                </>
              )}
            </div>
            <h1 className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-stone-900">
              {listing.title}
            </h1>
            <p className="mt-4 text-sm sm:text-base text-stone-700 leading-relaxed">
              {listing.description}
            </p>
          </div>

          {/* Specifications */}
          {Object.keys(listing.specifications || {}).length > 0 && (
            <div className="border-b border-stone-200 pb-6">
              <h2 className="text-lg font-bold text-stone-900 mb-4">Key Specifications</h2>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {Object.entries(listing.specifications).map(([key, val]) => (
                  <div
                    key={key}
                    className="rounded-xl border border-stone-200 bg-white p-3.5"
                  >
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                      {key}
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-stone-900">{val}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {/* Included Features */}
          <div className="border-b border-stone-200 pb-6">
            <h2 className="text-lg font-bold text-stone-900 mb-4">What’s Included</h2>
            <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-sm text-stone-700">
              {listing.features.map((feat) => (
                <li key={feat} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Rental Rules */}
          <div className="border-b border-stone-200 pb-6">
            <h2 className="text-lg font-bold text-stone-900 mb-3">Handover & Rental Terms</h2>
            <ul className="space-y-2 text-sm text-stone-600 list-disc pl-5">
              {listing.rules.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </div>

          {/* Host Card */}
          <div className="rounded-2xl border border-stone-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-stone-900 text-lg font-bold text-white">
                {listing.ownerName
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-stone-900">
                    Hosted by {listing.ownerName}
                  </h3>
                  {listing.ownerVerified && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <ShieldCheck className="h-4 w-4" />
                      Verified
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-stone-500">
                  Member since {listing.ownerJoinedYear} · {ownerStats.totalListings} listings ·{' '}
                  {ownerStats.responseRate} response rate ({ownerStats.responseTime})
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleMessageOwner}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              <MessageSquare className="h-4 w-4" />
              Message Host
            </button>
          </div>

          {/* Reviews */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-stone-900">
                Verified Reviews ({reviews.length})
              </h2>
              {user?.accountType === 'free' && (
                <Link
                  to="/subscription"
                  className="text-xs font-semibold text-[#FF385C] hover:underline"
                >
                  Upgrade for full review insights
                </Link>
              )}
            </div>

            {reviews.length === 0 ? (
              <p className="text-sm text-stone-500">
                No reviews yet. Be the first verified renter to share feedback after your booking.
              </p>
            ) : (
              <div className="space-y-4">
                {reviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
                          {rev.reviewerName}
                          {rev.reviewerVerified && (
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                        </p>
                        <p className="text-xs text-stone-500">
                          {new Date(rev.createdAt).toLocaleDateString('en-PK', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-sm font-bold text-stone-900">
                        <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                        {rev.rating.toFixed(1)}
                      </span>
                    </div>

                    <p className="text-sm text-stone-700 leading-relaxed">{rev.comment}</p>

                    {rev.ownerResponse ? (
                      <div className="rounded-xl bg-stone-50 p-3.5 text-xs text-stone-700 border border-stone-200/70">
                        <span className="font-semibold text-stone-900">Host response: </span>
                        {rev.ownerResponse.text}
                      </div>
                    ) : (
                      user?.id === listing.ownerId && (
                        <div>
                          {replyTargetId === rev.id ? (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Write a polite host response..."
                                className="flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleOwnerReply(rev.id)}
                                className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white"
                              >
                                Post
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setReplyTargetId(rev.id)}
                              className="text-xs font-semibold text-stone-600 hover:text-stone-900"
                            >
                              Reply as host
                            </button>
                          )}
                        </div>
                      )
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Contiguous Sticky Booking Module */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-2xl border border-stone-200 bg-white p-6 shadow-md space-y-5">
            <div className="flex items-baseline justify-between border-b border-stone-100 pb-4">
              <div>
                <span className="font-mono text-2xl font-extrabold text-stone-900 tabular-nums">
                  {formatCurrency(listing.price, listing.currency)}
                </span>
                <span className="text-sm text-stone-500"> / {listing.pricePeriod}</span>
              </div>
              {listing.reviewCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-800">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {listing.rating.toFixed(1)}
                </span>
              )}
            </div>

            <form onSubmit={handleReserve} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="pdp-start"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1"
                  >
                    Start Date
                  </label>
                  <input
                    id="pdp-start"
                    type="date"
                    required
                    value={startDate}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-medium text-stone-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pdp-end"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1"
                  >
                    End Date
                  </label>
                  <input
                    id="pdp-end"
                    type="date"
                    required
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-medium text-stone-900"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="pdp-guests"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1"
                >
                  Guests / Units (Max {listing.maxGuests || 10})
                </label>
                <input
                  id="pdp-guests"
                  type="number"
                  min={1}
                  max={listing.maxGuests || 20}
                  value={guests}
                  onChange={(e) => setGuests(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900"
                />
              </div>

              {dateConflict && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>Selected dates overlap an existing booking. Try different dates.</span>
                </div>
              )}

              {pricing && pricing.durationUnits > 0 && (
                <div className="space-y-2.5 border-t border-stone-100 pt-4 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <span>
                      {formatCurrency(pricing.unitPrice, listing.currency)} ×{' '}
                      {pricing.durationUnits} {listing.pricePeriod}(s)
                    </span>
                    <span className="font-mono tabular-nums text-stone-900">
                      {formatCurrency(pricing.subtotal, listing.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>Platform escrow fee (5%)</span>
                    <span className="font-mono tabular-nums text-stone-900">
                      {formatCurrency(pricing.serviceFee, listing.currency)}
                    </span>
                  </div>
                  {pricing.securityDeposit > 0 && (
                    <div className="flex justify-between text-stone-600">
                      <span>Refundable security deposit</span>
                      <span className="font-mono tabular-nums text-stone-900">
                        {formatCurrency(pricing.securityDeposit, listing.currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-stone-200 pt-3 font-bold text-stone-900">
                    <span>Total Due</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(pricing.totalAmount, listing.currency)}
                    </span>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={dateConflict || !pricing || pricing.durationUnits <= 0}
                className="w-full rounded-xl bg-[#FF385C] py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#E31C5F] disabled:opacity-50 transition-colors"
              >
                {listing.instantBooking ? 'Reserve Instantly' : 'Request to Book'}
              </button>
            </form>

            <div className="border-t border-stone-100 pt-4 flex items-center justify-between text-xs text-stone-500">
              <span>JazzCash · Easypaisa · Cards</span>
              <Link to="/disputes" className="hover:text-stone-900 underline">
                Report issue
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
