import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Building2, CheckCircle2, CreditCard, Lock, Smartphone } from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatCurrency } from '../../shared/pricing';
import type { BookingDTO, PaymentDTO, PaymentMethod } from '../../shared/types';
import { useToast } from '../context/ToastContext';

export function PaymentPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const { showToast } = useToast();

  const [booking, setBooking] = useState<BookingDTO | null>(null);
  const [payment, setPayment] = useState<PaymentDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const [method, setMethod] = useState<PaymentMethod>('jazzcash');
  const [mobileNumber, setMobileNumber] = useState('03001234567');
  const [mpin, setMpin] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [bankReference, setBankReference] = useState('');

  const loadPaymentDetails = () => {
    if (!bookingId) return;
    setLoading(true);
    setError(null);
    apiRequest<{ payment: PaymentDTO | null; booking: BookingDTO }>(
      `/api/v1/payments/booking/${bookingId}`
    )
      .then((res) => {
        setBooking(res.booking);
        setPayment(res.payment);
      })
      .catch((err) => {
        setBooking(null);
        setError(err instanceof Error ? err.message : 'Unable to load booking checkout.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPaymentDetails();
  }, [bookingId]);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    setProcessing(true);
    try {
      const res = await apiRequest<{ payment: PaymentDTO; booking: BookingDTO }>(
        '/api/v1/payments/process',
        {
          method: 'POST',
          body: JSON.stringify({
            bookingId: booking.id,
            method,
            mobileNumber,
            mpin,
            cardHolder,
            cardNumber,
            cardExpiry,
            cardCvc,
            bankReference,
          }),
        }
      );
      setPayment(res.payment);
      setBooking(res.booking);
      showToast('Payment completed! Reservation confirmed.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment could not be completed.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 space-y-4">
        <div className="h-8 w-56 rounded-xl bg-stone-200/70 animate-pulse" />
        <div className="h-72 rounded-2xl bg-stone-200/70 animate-pulse" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
        <p className="text-lg font-semibold text-stone-900">
          {error || 'Booking record not found.'}
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={loadPaymentDetails}
            className="rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-50"
          >
            Try Again
          </button>
          <Link
            to="/my-bookings"
            className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Go to My Bookings
          </Link>
        </div>
      </div>
    );
  }

  if (booking.paymentStatus === 'completed' && payment) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14">
        <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-stone-900">
              Booking #{booking.id} Confirmed
            </h1>
            <p className="mt-1.5 text-sm text-stone-600">{payment.gatewayMessage}</p>
          </div>

          <div className="rounded-xl bg-stone-50 border border-stone-200 p-5 text-left space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-stone-500">Transaction Reference</span>
              <span className="font-mono font-semibold text-stone-900">
                {payment.transactionRef}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Listing</span>
              <span className="font-medium text-stone-900 text-right max-w-[260px] truncate">
                {booking.listingTitle}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Dates</span>
              <span className="font-mono text-stone-900">
                {booking.startDate} → {booking.endDate}
              </span>
            </div>
            <div className="flex justify-between border-t border-stone-200 pt-2.5 font-bold">
              <span>Amount Paid</span>
              <span className="font-mono tabular-nums text-emerald-700">
                {formatCurrency(payment.amount, payment.currency)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to="/my-bookings"
              className="rounded-xl bg-stone-900 px-6 py-3 text-sm font-semibold text-white hover:bg-stone-800"
            >
              View My Bookings
            </Link>
            <Link
              to="/messages"
              className="rounded-xl border border-stone-300 px-6 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              Message Host
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">Secure Checkout</h1>
          <p className="mt-1 text-sm text-stone-600">
            Booking #{booking.id} · Protected by MyRental Escrow
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <Lock className="h-4 w-4" />
          Encrypted Checkout
        </span>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form onSubmit={handlePay} className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-5">
            <h2 className="text-base font-bold text-stone-900">Select Payment Method</h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  { id: 'jazzcash', label: 'JazzCash', icon: Smartphone },
                  { id: 'easypaisa', label: 'Easypaisa', icon: Smartphone },
                  { id: 'card', label: 'Card', icon: CreditCard },
                  { id: 'bank_transfer', label: 'IBFT Bank', icon: Building2 },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMethod(id)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border p-3.5 text-xs font-semibold transition-colors ${
                    method === id
                      ? 'border-[#FF385C] bg-[#FFF1F3] text-[#FF385C]'
                      : 'border-stone-200 text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </button>
              ))}
            </div>

            {(method === 'jazzcash' || method === 'easypaisa') && (
              <div className="space-y-4 pt-2">
                <div>
                  <label htmlFor="pay-mobile" className="block text-xs font-semibold text-stone-700 mb-1">
                    {method === 'jazzcash' ? 'JazzCash' : 'Easypaisa'} Mobile Account (03XX-XXXXXXX)
                  </label>
                  <input
                    id="pay-mobile"
                    type="tel"
                    required
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="03001234567"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="pay-mpin" className="block text-xs font-semibold text-stone-700 mb-1">
                    Wallet MPIN / Verification PIN (4–6 digits)
                  </label>
                  <input
                    id="pay-mpin"
                    type="password"
                    required
                    maxLength={6}
                    value={mpin}
                    onChange={(e) => setMpin(e.target.value)}
                    placeholder="••••"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
              </div>
            )}

            {method === 'card' && (
              <div className="space-y-4 pt-2">
                <div>
                  <label htmlFor="card-holder" className="block text-xs font-semibold text-stone-700 mb-1">
                    Cardholder Name
                  </label>
                  <input
                    id="card-holder"
                    type="text"
                    required
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    placeholder="Bilal Ahmed"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="card-num" className="block text-xs font-semibold text-stone-700 mb-1">
                    Card Number (Luhn Validated)
                  </label>
                  <input
                    id="card-num"
                    type="text"
                    required
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="4242 4242 4242 4242"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="card-exp" className="block text-xs font-semibold text-stone-700 mb-1">
                      Expiry (MM/YY)
                    </label>
                    <input
                      id="card-exp"
                      type="text"
                      required
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="12/28"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="card-cvc" className="block text-xs font-semibold text-stone-700 mb-1">
                      CVC
                    </label>
                    <input
                      id="card-cvc"
                      type="password"
                      required
                      maxLength={4}
                      value={cardCvc}
                      onChange={(e) => setCardCvc(e.target.value)}
                      placeholder="123"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {method === 'bank_transfer' && (
              <div className="space-y-4 pt-2">
                <div className="rounded-xl bg-stone-50 border border-stone-200 p-4 text-xs text-stone-700 space-y-1">
                  <p className="font-semibold text-stone-900">MyRental Escrow IBAN (Meezan Bank)</p>
                  <p className="font-mono">PK36 MEZN 0002 1801 0492 8173</p>
                </div>
                <div>
                  <label htmlFor="bank-ref" className="block text-xs font-semibold text-stone-700 mb-1">
                    IBFT Transaction Reference Number
                  </label>
                  <input
                    id="bank-ref"
                    type="text"
                    required
                    value={bankReference}
                    onChange={(e) => setBankReference(e.target.value)}
                    placeholder="IBFT-992841"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={processing}
            className="w-full rounded-xl bg-[#FF385C] py-3.5 text-sm font-semibold text-white hover:bg-[#E31C5F] disabled:opacity-50"
          >
            {processing
              ? 'Authorizing Payment...'
              : `Pay ${formatCurrency(booking.totalAmount, booking.currency)}`}
          </button>
        </form>

        <aside className="lg:col-span-5">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
            <h3 className="text-base font-bold text-stone-900">Order Summary</h3>
            <p className="text-sm font-medium text-stone-800">{booking.listingTitle}</p>
            <p className="text-xs text-stone-500">
              {booking.startDate} → {booking.endDate} ({booking.durationUnits} {booking.pricePeriod}
              (s))
            </p>
            <div className="space-y-2 border-t border-stone-100 pt-3 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="font-mono">{formatCurrency(booking.subtotal, booking.currency)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Service Fee (5%)</span>
                <span className="font-mono">
                  {formatCurrency(booking.serviceFee, booking.currency)}
                </span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Refundable Deposit</span>
                <span className="font-mono">
                  {formatCurrency(booking.securityDeposit, booking.currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-stone-200 pt-3 font-bold text-stone-900">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(booking.totalAmount, booking.currency)}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
