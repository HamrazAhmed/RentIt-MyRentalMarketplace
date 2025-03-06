import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const DEMO_ACCOUNTS = [
  { label: 'Verified Host (Paid)', email: 'owner@myrental.pk', role: 'Dual Role · Lahore' },
  { label: 'Renter (Free Tier)', email: 'renter@myrental.pk', role: 'Renter · Islamabad' },
  { label: 'Dual Role (Karachi)', email: 'dual@myrental.pk', role: 'Host & Renter · Paid' },
  { label: 'Platform Admin', email: 'admin@myrental.pk', role: 'Trust & Safety Admin' },
];

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      showToast('Welcome back to MyRental Marketplace!', 'success');
      navigate(redirect);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('Password123!');
    setError('');
    setSubmitting(true);
    try {
      await login(demoEmail, 'Password123!');
      showToast('Signed in successfully.', 'success');
      navigate(redirect);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-extrabold text-stone-900">Sign in to MyRental</h1>
        <p className="mt-1.5 text-sm text-stone-600">
          Manage your bookings, listings, messages, and escrow payments.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-stone-700 mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.pk"
                className="w-full rounded-xl border border-stone-300 py-2.5 ps-10 pe-3 text-sm focus:border-stone-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-stone-700 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-stone-300 py-2.5 ps-10 pe-3 text-sm focus:border-stone-900 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#FF385C] py-3 text-sm font-semibold text-white hover:bg-[#E31C5F] disabled:opacity-50"
          >
            {submitting ? 'Signing in...' : 'Log in'}
          </button>
        </form>

        <div className="mt-6 border-t border-stone-100 pt-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
            Quick Demo Accounts (Password: Password123!)
          </p>
          <div className="grid grid-cols-1 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={submitting}
                onClick={() => quickLogin(acc.email)}
                className="flex items-center justify-between rounded-xl border border-stone-200 px-3.5 py-2.5 text-start text-xs hover:bg-stone-50 transition-colors"
              >
                <div>
                  <span className="font-semibold text-stone-900 block">{acc.label}</span>
                  <span className="text-stone-500">{acc.email}</span>
                </div>
                <span className="text-[11px] font-medium text-stone-500">{acc.role}</span>
              </button>
            ))}
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-stone-600">
          New to MyRental?{' '}
          <Link to="/register" className="font-semibold text-[#FF385C] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
