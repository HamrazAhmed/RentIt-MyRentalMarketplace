import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Sparkles } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { UserDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function SubscriptionPage() {
  const { user, setUser } = useAuth();
  const { showToast, confirmAction } = useToast();
  const [busy, setBusy] = useState(false);

  const handleUpgrade = async (plan: 'monthly_pkr' | 'monthly_usd') => {
    setBusy(true);
    try {
      const res = await apiRequest<{ user: UserDTO; message: string }>(
        '/api/subscriptions/upgrade',
        {
          method: 'POST',
          body: JSON.stringify({ plan }),
        }
      );
      setUser(res.user);
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upgrade failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    const ok = await confirmAction({
      title: 'Cancel MyRental Premium?',
      message: 'Your account will return to the Free tier with 48-hour listing durations and marketplace ads.',
      confirmLabel: 'Downgrade to Free',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ user: UserDTO; message: string }>(
        '/api/subscriptions/cancel',
        { method: 'POST' }
      );
      setUser(res.user);
      showToast(res.message, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancel failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 space-y-10">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-extrabold text-stone-900">Membership & Plans</h1>
        <p className="mt-2 text-sm text-stone-600">
          Choose the tier that matches how you rent and host on MyRental Marketplace.
        </p>
      </div>

      {user && (
        <div className="rounded-2xl border border-stone-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Current Active Plan
            </p>
            <p className="mt-0.5 text-lg font-bold text-stone-900">
              {user.accountType === 'paid' ? 'MyRental Premium (Ad-Free)' : 'Free Account'}
            </p>
          </div>
          {user.accountType === 'paid' && (
            <button
              type="button"
              disabled={busy}
              onClick={handleCancel}
              className="rounded-xl border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              Cancel Subscription
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-stone-200 bg-white p-8 flex flex-col justify-between">
          <div>
            <h2 className="text-xl font-bold text-stone-900">Premium Monthly (PKR)</h2>
            <p className="mt-2 font-mono text-3xl font-extrabold text-stone-900 tabular-nums">
              Rs. 500<span className="font-sans text-sm font-normal text-stone-500"> / month</span>
            </p>
            <ul className="mt-6 space-y-3 text-sm text-stone-700">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-600" /> Zero ads across all marketplace pages
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-600" /> 30-day active listing duration
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-600" /> Verified Customer badge & featured search boost
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-600" /> Priority dispute desk & review analytics
              </li>
            </ul>
          </div>
          {user ? (
            <button
              type="button"
              disabled={busy || user.subscription?.plan === 'monthly_pkr'}
              onClick={() => handleUpgrade('monthly_pkr')}
              className="mt-8 w-full rounded-xl bg-[#FF385C] py-3 text-sm font-semibold text-white hover:bg-[#E31C5F] disabled:opacity-50"
            >
              {user.subscription?.plan === 'monthly_pkr'
                ? 'Current Plan'
                : 'Activate PKR Premium'}
            </button>
          ) : (
            <Link
              to="/login?redirect=/subscription"
              className="mt-8 block rounded-xl bg-[#FF385C] py-3 text-center text-sm font-semibold text-white"
            >
              Sign in to Upgrade
            </Link>
          )}
        </div>

        <div className="rounded-2xl border-2 border-stone-900 bg-stone-900 text-white p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-rose-400" />
              <h2 className="text-xl font-bold">International Monthly (USD)</h2>
            </div>
            <p className="mt-2 font-mono text-3xl font-extrabold tabular-nums">
              $7.99<span className="font-sans text-sm font-normal text-stone-400"> / month</span>
            </p>
            <ul className="mt-6 space-y-3 text-sm text-stone-200">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-rose-400" /> All Premium PKR benefits included
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-rose-400" /> Designed for overseas Pakistanis & international visitors
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-rose-400" /> USD billing & multi-currency booking receipts
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-rose-400" /> Dedicated aviation & yacht concierge support
              </li>
            </ul>
          </div>
          {user ? (
            <button
              type="button"
              disabled={busy || user.subscription?.plan === 'monthly_usd'}
              onClick={() => handleUpgrade('monthly_usd')}
              className="mt-8 w-full rounded-xl bg-white py-3 text-sm font-semibold text-stone-900 hover:bg-stone-100 disabled:opacity-50"
            >
              {user.subscription?.plan === 'monthly_usd'
                ? 'Current Plan'
                : 'Activate USD Premium'}
            </button>
          ) : (
            <Link
              to="/login?redirect=/subscription"
              className="mt-8 block rounded-xl bg-white py-3 text-center text-sm font-semibold text-stone-900"
            >
              Sign in to Upgrade
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
