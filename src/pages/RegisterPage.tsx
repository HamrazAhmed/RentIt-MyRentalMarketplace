import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PAKISTAN_CITIES } from '../../shared/categories';
import type { AccountType, UserRole } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function RegisterPage() {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Lahore');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('dual_role');
  const [accountType, setAccountType] = useState<AccountType>(
    searchParams.get('type') === 'paid' ? 'paid' : 'free'
  );
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setSubmitting(true);
    try {
      await register({
        firstName,
        lastName,
        email,
        phone,
        password,
        role,
        accountType,
        city,
      });
      showToast('Account created! Welcome to MyRental Marketplace.', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-extrabold text-stone-900">Create your MyRental account</h1>
        <p className="mt-1.5 text-sm text-stone-600">
          Join Pakistan’s trusted marketplace to rent or list across 8 categories.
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-first" className="block text-xs font-semibold text-stone-700 mb-1">
                First Name
              </label>
              <input
                id="reg-first"
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="reg-last" className="block text-xs font-semibold text-stone-700 mb-1">
                Last Name
              </label>
              <input
                id="reg-last"
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-semibold text-stone-700 mb-1">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.pk"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-phone" className="block text-xs font-semibold text-stone-700 mb-1">
                Mobile Number
              </label>
              <input
                id="reg-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 1234567"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="reg-city" className="block text-xs font-semibold text-stone-700 mb-1">
                City
              </label>
              <select
                id="reg-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              >
                {PAKISTAN_CITIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-semibold text-stone-700 mb-1">
              Password (minimum 8 characters)
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label htmlFor="reg-role" className="block text-xs font-semibold text-stone-700 mb-1">
                How will you use MyRental?
              </label>
              <select
                id="reg-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              >
                <option value="dual_role">Both Rent & Host (Dual Role)</option>
                <option value="renter">Renter Only</option>
                <option value="owner">Host / Owner Only</option>
              </select>
            </div>
            <div>
              <label htmlFor="reg-tier" className="block text-xs font-semibold text-stone-700 mb-1">
                Membership Plan
              </label>
              <select
                id="reg-tier"
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as AccountType)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              >
                <option value="free">Free Account (Rs. 0)</option>
                <option value="paid">Premium Account (Rs. 500/mo)</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#FF385C] py-3 text-sm font-semibold text-white hover:bg-[#E31C5F] disabled:opacity-50 mt-2"
          >
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-stone-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#FF385C] hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
