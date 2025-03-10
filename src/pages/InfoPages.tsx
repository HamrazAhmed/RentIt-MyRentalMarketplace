import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCircle2, Globe2, HelpCircle, Lock, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { UserDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { useToast } from '../context/ToastContext';

export function SafetyGuidelinesPage() {
  const pillars = [
    {
      title: 'Verify Before Handover',
      body: 'Inspect the host’s Verified badge, review history, and confirm original CNIC details at property check-in or vehicle handover.',
    },
    {
      title: 'Always Pay Inside MyRental Escrow',
      body: 'Complete JazzCash, Easypaisa, Card, or IBFT payments strictly inside MyRental so your rental fee and security deposit stay protected.',
    },
    {
      title: 'Document Condition at Pickup & Return',
      body: 'Take timestamped handover photos of vehicles, cinema rigs, couture garments, or properties and share them inside MyRental Messages.',
    },
    {
      title: 'Maintain Updated Emergency Contacts',
      body: 'Add a trusted family member in Emergency Contacts before road trips, farmhouse stays, or Karachi marine charters.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#FF385C]">
          Trust & Safety Standards
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-stone-900">Safety Guidelines</h1>
        <p className="mt-2 text-sm text-stone-600 leading-relaxed">
          Every booking on MyRental Marketplace is backed by multi-layer identity verification,
          escrow deposit protection, and 24/7 dispute mediation.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {pillars.map((p) => (
          <div key={p.title} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-bold text-stone-900">{p.title}</h2>
            <p className="text-sm text-stone-600 leading-relaxed">{p.body}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-stone-900 text-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold">Need immediate safety or dispute support?</h3>
          <p className="text-xs text-stone-300 mt-1">
            Review emergency numbers or open a mediated case anytime.
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            to="/emergency-contacts"
            className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-stone-900"
          >
            Emergency Contacts
          </Link>
          <Link
            to="/disputes"
            className="rounded-xl bg-[#FF385C] px-4 py-2 text-xs font-semibold text-white"
          >
            Open Dispute
          </Link>
        </div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { user, setUser } = useAuth();
  const { lang, setLang } = useI18n();
  const { showToast } = useToast();

  const [currency, setCurrency] = useState<'PKR' | 'USD'>(user?.currency || 'PKR');
  const [notifications, setNotifications] = useState(
    user?.notifications || {
      bookingUpdates: true,
      messages: true,
      promotions: false,
      securityAlerts: true,
    }
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setCurrency(user.currency || 'PKR');
      setNotifications(user.notifications);
    }
  }, [user?.id]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ user: UserDTO }>('/api/v1/profile', {
        method: 'PUT',
        body: JSON.stringify({ language: lang, currency, notifications }),
      });
      setUser(res.user);
      showToast('Preferences saved.', 'success');
    } catch {
      showToast('Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6">
      <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">Account Settings</h1>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-5">
        <div className="flex items-center gap-2 text-base font-bold text-stone-900">
          <Globe2 className="h-4 w-4 text-[#FF385C]" />
          Language & Currency
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-lang" className="block text-xs font-semibold text-stone-700 mb-1">
              Interface Language
            </label>
            <select
              id="set-lang"
              value={lang}
              onChange={(e) => setLang(e.target.value as 'en' | 'ur')}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            >
              <option value="en">English (LTR)</option>
              <option value="ur">اردو (Urdu — RTL)</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-curr" className="block text-xs font-semibold text-stone-700 mb-1">
              Display Currency
            </label>
            <select
              id="set-curr"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as 'PKR' | 'USD')}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            >
              <option value="PKR">PKR (Rs.)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-bold text-stone-900">
          <Bell className="h-4 w-4 text-[#FF385C]" />
          Notifications
        </div>
        {(
          [
            ['bookingUpdates', 'Booking confirmations & handover reminders'],
            ['messages', 'Direct messages from hosts and renters'],
            ['securityAlerts', 'Account login & verification alerts'],
            ['promotions', 'Seasonal offers and marketplace tips'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center justify-between text-sm text-stone-700 cursor-pointer">
            <span>{label}</span>
            <input
              type="checkbox"
              checked={notifications[key]}
              onChange={(e) =>
                setNotifications((prev) => ({ ...prev, [key]: e.target.checked }))
              }
            />
          </label>
        ))}

        {user ? (
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="mt-2 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        ) : (
          <p className="text-xs text-stone-500">
            <Link to="/login" className="font-semibold text-[#FF385C]">
              Sign in
            </Link>{' '}
            to sync settings across devices.
          </p>
        )}
      </div>
    </div>
  );
}

export function HelpPage() {
  const faqs = [
    {
      q: 'How does MyRental escrow protect my security deposit?',
      a: 'When you pay via JazzCash, Easypaisa, Card, or IBFT, your security deposit is held separately in escrow and released back to your wallet once the host marks the booking completed without damage.',
    },
    {
      q: 'What is the difference between a Free Account and a Paid Account?',
      a: 'Free accounts can browse, book, and publish listings for 48 hours with marketplace announcements. Paid accounts (Rs. 500/mo or $7.99/mo) remove all ads, keep listings live for 30 days, and unlock the full 5-layer Verified Customer badge.',
    },
    {
      q: 'Can I be both a Renter and a Host with one account?',
      a: 'Yes! Choose Dual Role during sign-up or click "Switch to Host" inside your header menu anytime to list items while keeping your renter booking history.',
    },
    {
      q: 'Which payment gateways are supported in Pakistan?',
      a: 'We natively support JazzCash mobile accounts, Easypaisa wallets, Visa/Mastercard credit & debit cards, and IBFT bank transfers.',
    },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold text-stone-900 flex items-center gap-2.5">
          <HelpCircle className="h-7 w-7 text-[#FF385C]" />
          Help & Support Center
        </h1>
        <p className="mt-2 text-sm text-stone-600">
          Answers to common questions about bookings, hosting, verification, and Pakistani payments.
        </p>
      </div>

      <div className="space-y-4">
        {faqs.map((item) => (
          <div key={item.q} className="rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              {item.q}
            </h2>
            <p className="mt-2 text-sm text-stone-600 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Lock className="h-5 w-5 text-stone-500 shrink-0" />
          <div className="text-sm">
            <p className="font-bold text-stone-900">Still need assistance?</p>
            <p className="text-xs text-stone-500">
              Submit a support ticket, review our refund rules, or open a mediated dispute case.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/contact"
            className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            Contact Support
          </Link>
          <Link
            to="/disputes"
            className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
          >
            Open Resolution Desk
          </Link>
        </div>
      </div>
    </div>
  );
}
