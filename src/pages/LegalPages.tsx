import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FileText,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Shield,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function TermsOfServicePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#FF385C]">
          Legal · Effective November 2026
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-stone-900 flex items-center gap-2.5">
          <FileText className="h-7 w-7 text-[#FF385C] shrink-0" />
          Terms of Service
        </h1>
        <p className="mt-2 text-sm text-stone-600 leading-relaxed">
          These Terms govern your use of MyRental Marketplace Pakistan as a Renter, Host, or Dual-Role
          member across all 8 marketplace categories.
        </p>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 space-y-6 text-sm text-stone-700 leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">1. Marketplace Scope & Eligibility</h2>
          <p>
            MyRental operates a peer-to-peer rental platform connecting verified Hosts and Renters across
            Pakistan for Property, Vehicles, Designer & Bridal Clothes, Equipment, Service Providers,
            Animals, Marine Boats, and Air Transport. You must be at least 18 years old and possess a
            valid Pakistani CNIC or passport to enter into rental agreements.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">2. Account Tiers & Listing Visibility</h2>
          <p>
            Free accounts may browse, book, and publish listings that remain active for 48 hours and
            display marketplace sponsor announcements. Paid Premium members (Rs. 500/month or $7.99/month)
            receive ad-free browsing, 30-day listing duration, and priority access to the 5-layer Verified
            Customer badge.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">3. Bookings, Service Fees & Escrow</h2>
          <p>
            Every booking total consists of the Host’s rental subtotal, a transparent 5% platform service
            fee, and any listing-specified refundable security deposit. Payments settled via JazzCash,
            Easypaisa, Visa/Mastercard, or IBFT are held in MyRental escrow. Unpaid pending reservations
            expire automatically after 30 minutes so listing calendars are never held indefinitely.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">4. Host & Renter Responsibilities</h2>
          <p>
            Hosts warrant that listed properties, vehicles, couture items, or equipment are accurately
            described, legally owned or authorized for sub-rental, and safe for handover. Renters agree to
            return rented assets in the documented handover condition, adhere to listing rules, and settle
            all payments strictly inside MyRental escrow. Off-platform payments void escrow protection.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">5. Disputes, Enforcement & Suspension</h2>
          <p>
            In the event of damage, misrepresentation, or no-show, either party may open a formal case via
            the <Link to="/disputes" className="font-semibold text-[#FF385C] underline">Dispute Resolution Center</Link>.
            MyRental administrators review timestamped handover photos, messages, and payment logs and may
            issue full/partial refunds, pause listings, or suspend accounts that violate platform safety rules.
          </p>
        </section>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#FF385C]">
          Data Protection · Last Updated November 2026
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-stone-900 flex items-center gap-2.5">
          <Shield className="h-7 w-7 text-emerald-600 shrink-0" />
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-stone-600 leading-relaxed">
          How MyRental collects, protects, and minimizes your personal, identity verification, and
          payment data.
        </p>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 space-y-6 text-sm text-stone-700 leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">1. Information We Collect</h2>
          <p>
            We collect only the information needed to operate safe peer-to-peer rentals: account details
            (name, email, Pakistani mobile number, city), optional 5-layer verification records (including
            13-digit CNIC for Verified status), booking & messaging history, emergency contacts you
            explicitly save, and payment transaction references returned by JazzCash, Easypaisa, or card
            processors.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">2. What We Never Store</h2>
          <p>
            MyRental never stores raw credit/debit card numbers, CVC codes, or JazzCash/Easypaisa wallet
            MPINs in our database or application logs. Passwords are one-way hashed using bcrypt, and
            sensitive fields are automatically redacted from server logs.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">3. Sessions, Cookies & Security</h2>
          <p>
            Authentication uses short-lived JWT access tokens kept exclusively in browser memory (never in
            localStorage) paired with rotating, HttpOnly refresh cookies. You can rotate all sessions at
            any time by updating your password in <Link to="/profile" className="font-semibold text-[#FF385C] underline">Profile Settings</Link>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">4. Notifications & Data Controls</h2>
          <p>
            You control which email notifications you receive for booking updates, messages, security alerts,
            and promotions inside <Link to="/settings" className="font-semibold text-[#FF385C] underline">Account Settings</Link>.
            Transactional security notices (such as account suspension or verified dispute outcomes) may
            still be sent to protect your account.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-bold text-stone-900">5. Data Deletion & Privacy Requests</h2>
          <p>
            To request an export or deletion of your personal data (subject to statutory financial record
            retention for settled escrow transactions), contact our Data Privacy Officer via the{' '}
            <Link to="/contact" className="font-semibold text-[#FF385C] underline">Contact & Support</Link> page.
          </p>
        </section>
      </div>
    </div>
  );
}

export function RefundPolicyPage() {
  const tiers = [
    {
      window: 'Unpaid Pending Booking',
      refund: 'No charge — Dates released',
      detail: 'Unpaid reservations can be cancelled at any time with zero penalty, or expire automatically after 30 minutes.',
    },
    {
      window: 'Host or Platform Cancellation',
      refund: '100% Full Refund',
      detail: 'If a Host cancels a confirmed booking, the Renter receives 100% of the rental subtotal, 5% service fee, and security deposit.',
    },
    {
      window: 'Renter Cancels ≥ 48 Hours Before Start',
      refund: '100% Full Refund',
      detail: 'Full return of rental subtotal, platform service fee, and refundable security deposit.',
    },
    {
      window: 'Renter Cancels 24–48 Hours Before Start',
      refund: '50% Rental + 100% Deposit',
      detail: 'Half of the rental subtotal and 100% of the security deposit are refunded; the 5% service fee is retained.',
    },
    {
      window: 'Renter Cancels < 24 Hours Before Start',
      refund: '100% Security Deposit Only',
      detail: 'Your security deposit is always returned in full; the rental subtotal and service fee are non-refundable.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#FF385C]">
          Escrow Protection · Transparent Rules
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-stone-900 flex items-center gap-2.5">
          <RotateCcw className="h-7 w-7 text-[#FF385C] shrink-0" />
          Refund & Cancellation Policy
        </h1>
        <p className="mt-2 text-sm text-stone-600 leading-relaxed">
          Clear, automated refund eligibility tiers applied consistently across JazzCash, Easypaisa,
          Visa/Mastercard, and IBFT bookings.
        </p>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs uppercase text-stone-500">
              <tr>
                <th className="py-3.5 px-5 text-start">Cancellation Timing</th>
                <th className="py-3.5 px-5 text-start">Refund Eligibility</th>
                <th className="py-3.5 px-5 text-start">What Is Returned</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {tiers.map((row) => (
                <tr key={row.window}>
                  <td className="py-4 px-5 font-semibold text-stone-900 whitespace-nowrap">
                    {row.window}
                  </td>
                  <td className="py-4 px-5 font-semibold text-emerald-700 whitespace-nowrap">
                    {row.refund}
                  </td>
                  <td className="py-4 px-5 text-stone-600 text-xs leading-relaxed">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4 text-sm text-stone-700 leading-relaxed">
        <h2 className="text-base font-bold text-stone-900">How Refunds Are Tracked & Settled</h2>
        <ol className="list-decimal ps-5 space-y-2">
          <li>
            When you cancel a paid booking in <Link to="/my-bookings" className="font-semibold text-[#FF385C] underline">My Bookings</Link>,
            MyRental immediately calculates your exact eligible refund amount and moves the payment status
            to <strong>Refund Pending</strong>.
          </li>
          <li>
            Our finance team verifies the booking record and issues the refund back to your original
            JazzCash, Easypaisa, card, or IBFT account within 2–5 business days, recording an official
            refund reference number on your payment receipt and sending an email + in-app confirmation.
          </li>
          <li>
            Security deposits on completed bookings are released in full once the Host confirms undamaged
            return. If a Host claims damage, funds remain locked in escrow until mediated through our{' '}
            <Link to="/disputes" className="font-semibold text-[#FF385C] underline">Dispute Center</Link>.
          </li>
        </ol>
      </div>
    </div>
  );
}

export function ContactSupportPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState(user ? `${user.firstName} ${user.lastName}` : '');
  const [email, setEmail] = useState(user?.email || '');
  const [topic, setTopic] = useState<'booking' | 'payment_refund' | 'verification' | 'safety' | 'hosting' | 'other'>('booking');
  const [bookingId, setBookingId] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest<{ ticketId: string }>('/api/v1/support/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, topic, bookingId, message }),
      });
      setTicketId(res.ticketId);
      setMessage('');
      setBookingId('');
      showToast(`Support ticket ${res.ticketId} submitted.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send support message.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#FF385C]">
          24/7 Pakistan Support Desk
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-stone-900">Contact & Support</h1>
        <p className="mt-2 text-sm text-stone-600">
          Need help with a booking, JazzCash/Easypaisa refund, CNIC verification, or urgent safety issue?
          Reach our Lahore, Islamabad, or Karachi trust team directly.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-2">
            <Mail className="h-5 w-5 text-[#FF385C]" />
            <h2 className="text-sm font-bold text-stone-900">Email Support</h2>
            <p className="text-xs text-stone-600">support@myrental.pk</p>
            <p className="text-xs text-stone-500">Average response time under 12 hours.</p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-2">
            <Phone className="h-5 w-5 text-emerald-600" />
            <h2 className="text-sm font-bold text-stone-900">Trust & Escrow Helpline</h2>
            <p className="text-xs text-stone-600">+92 (42) 111-697-368</p>
            <p className="text-xs text-stone-500 flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> 9:00 AM – 11:00 PM PKT (Daily)
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-2">
            <MapPin className="h-5 w-5 text-stone-600" />
            <h2 className="text-sm font-bold text-stone-900">Head Office</h2>
            <p className="text-xs text-stone-600">
              Suite 402, Commercial Broadway, DHA Phase 6, Lahore, Pakistan
            </p>
          </div>
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-stone-200 bg-white p-6 sm:p-8">
          {ticketId ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h2 className="text-lg font-bold text-stone-900">Support Request Received</h2>
              <p className="text-sm text-stone-600">
                Reference <span className="font-mono font-bold text-stone-900">{ticketId}</span> has
                been logged and a confirmation email was sent to <strong>{email}</strong>.
              </p>
              <button
                type="button"
                onClick={() => setTicketId(null)}
                className="mt-2 rounded-xl bg-stone-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-stone-800"
              >
                Submit Another Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-base font-bold text-stone-900">Send a Message to Support</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sup-name" className="block text-xs font-semibold text-stone-700 mb-1">
                    Full Name
                  </label>
                  <input
                    id="sup-name"
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="sup-email" className="block text-xs font-semibold text-stone-700 mb-1">
                    Email Address
                  </label>
                  <input
                    id="sup-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sup-topic" className="block text-xs font-semibold text-stone-700 mb-1">
                    Topic
                  </label>
                  <select
                    id="sup-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value as typeof topic)}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                  >
                    <option value="booking">Booking & Handover</option>
                    <option value="payment_refund">Payment & Escrow Refund</option>
                    <option value="verification">CNIC & Identity Verification</option>
                    <option value="safety">Safety & Emergency</option>
                    <option value="hosting">Hosting & Listings</option>
                    <option value="other">General Inquiry</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="sup-bkg" className="block text-xs font-semibold text-stone-700 mb-1">
                    Booking Reference (optional)
                  </label>
                  <input
                    id="sup-bkg"
                    type="text"
                    value={bookingId}
                    onChange={(e) => setBookingId(e.target.value)}
                    placeholder="e.g. bkg-1001"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="sup-msg" className="block text-xs font-semibold text-stone-700 mb-1">
                  How can we help?
                </label>
                <textarea
                  id="sup-msg"
                  rows={4}
                  required
                  minLength={15}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your issue including dates, listing title, or payment reference..."
                  className="w-full rounded-xl border border-stone-300 p-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#E31C5F] disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Support Request'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
