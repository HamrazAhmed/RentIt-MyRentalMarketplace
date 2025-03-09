import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest } from '../api/client';
import { CATEGORIES, CATEGORY_MAP, PAKISTAN_CITIES } from '../../shared/categories';
import { formatCurrency } from '../../shared/pricing';
import { hasPermission } from '../../shared/rbac';
import type { CategorySlug, ListingDTO, PricePeriod } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function CreateListingPage() {
  const { user, enableHosting } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  const [category, setCategory] = useState<CategorySlug>('property');
  const [subcategory, setSubcategory] = useState(CATEGORY_MAP.property.subcategories[0]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState('Lahore');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [price, setPrice] = useState('15000');
  const [pricePeriod, setPricePeriod] = useState<PricePeriod>('day');
  const [securityDeposit, setSecurityDeposit] = useState('10000');
  const [maxGuests, setMaxGuests] = useState('4');
  const [instantBooking, setInstantBooking] = useState(true);
  const [featuresText, setFeaturesText] = useState('Verified Handover, 24/7 Support, Clean Condition');
  const [rulesText, setRulesText] = useState('Valid CNIC required at handover, Return on scheduled time');

  const canHost = user && hasPermission(user.role, 'createListing');

  const handleEnableHost = async () => {
    try {
      await enableHosting();
      showToast('Host privileges activated on your account!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not enable host mode.', 'error');
    }
  };

  const handleCategoryPick = (slug: CategorySlug) => {
    setCategory(slug);
    setSubcategory(CATEGORY_MAP[slug].subcategories[0]);
  };

  const validateStep = (targetStep: number): boolean => {
    if (step === 2 && targetStep > 2) {
      if (title.trim().length < 6) {
        showToast('Listing title must be at least 6 characters.', 'error');
        return false;
      }
      if (description.trim().length < 20) {
        showToast('Description must be at least 20 characters.', 'error');
        return false;
      }
      if (!address.trim()) {
        showToast('Street address or locality is required.', 'error');
        return false;
      }
    }
    if (step === 3 && targetStep > 3) {
      if (!Number(price) || Number(price) <= 0) {
        showToast('Please enter a valid positive rental price.', 'error');
        return false;
      }
    }
    return true;
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/login?redirect=/create-listing');
      return;
    }
    setSubmitting(true);
    try {
      const features = featuresText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const rules = rulesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await apiRequest<{ listing: ListingDTO }>('/api/v1/listings', {
        method: 'POST',
        body: JSON.stringify({
          category,
          subcategory,
          title,
          description,
          city,
          area,
          address,
          price: Number(price),
          pricePeriod,
          securityDeposit: Number(securityDeposit) || 0,
          maxGuests: Number(maxGuests) || 1,
          instantBooking,
          features,
          rules,
          images: [CATEGORY_MAP[category].image],
        }),
      });
      showToast('Listing published successfully!', 'success');
      navigate(`/listing/${res.listing.id}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not publish listing.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-stone-200 bg-white p-8">
          <h1 className="text-2xl font-extrabold text-stone-900">Become a Host on MyRental</h1>
          <p className="mt-2 text-sm text-stone-600">
            Sign in or create an account to list properties, vehicles, couture, equipment, or
            specialty services across Pakistan.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/login?redirect=/create-listing"
              className="rounded-xl bg-[#FF385C] px-6 py-3 text-sm font-semibold text-white hover:bg-[#E31C5F]"
            >
              Sign in to Host
            </Link>
            <Link
              to="/register"
              className="rounded-xl border border-stone-300 px-6 py-3 text-sm font-semibold text-stone-800"
            >
              Register
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!canHost) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-stone-200 bg-white p-8 space-y-4">
          <h1 className="text-2xl font-extrabold text-stone-900">Activate Host Mode</h1>
          <p className="text-sm text-stone-600">
            Your account is currently set to Renter only. Enable Dual Role hosting in one click to
            publish listings while keeping your renter history.
          </p>
          <button
            type="button"
            onClick={handleEnableHost}
            className="rounded-xl bg-[#FF385C] px-6 py-3 text-sm font-semibold text-white hover:bg-[#E31C5F]"
          >
            Activate Host Mode Now
          </button>
        </div>
      </div>
    );
  }

  const catDef = CATEGORY_MAP[category];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">Create a New Listing</h1>
        <p className="mt-1 text-sm text-stone-600">
          {user.accountType === 'paid'
            ? 'Premium account: your listing stays live for 30 days with featured visibility.'
            : 'Free account: listings stay active for 48 hours. Upgrade anytime for 30-day listings.'}
        </p>

        {/* Stepper */}
        <ol className="mt-6 grid grid-cols-4 gap-2 text-xs font-semibold">
          {['1. Category', '2. Details', '3. Pricing', '4. Publish'].map((label, idx) => {
            const num = idx + 1;
            const active = num === step;
            const done = num < step;
            return (
              <li
                key={label}
                className={`rounded-xl border px-3 py-2 text-center ${
                  active
                    ? 'border-stone-900 bg-stone-900 text-white'
                    : done
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-stone-200 bg-white text-stone-500'
                }`}
              >
                {label}
              </li>
            );
          })}
        </ol>
      </div>

      <form
        onSubmit={handlePublish}
        className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 shadow-sm space-y-6"
      >
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-stone-900 mb-3">Choose a Category</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => handleCategoryPick(c.slug)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      category === c.slug
                        ? 'border-[#FF385C] bg-[#FFF1F3] ring-1 ring-[#FF385C]'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <img
                      src={c.image}
                      alt={c.name}
                      className="h-16 w-full rounded-lg object-cover mb-2"
                    />
                    <span className="block text-xs font-bold text-stone-900">{c.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="cl-sub" className="block text-xs font-semibold text-stone-700 mb-1.5">
                Subcategory (validated for {catDef.name})
              </label>
              <select
                id="cl-sub"
                value={subcategory}
                onChange={(e) => setSubcategory(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              >
                {catDef.subcategories.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-stone-900">Listing Details & Location</h2>
            <div>
              <label htmlFor="cl-title" className="block text-xs font-semibold text-stone-700 mb-1">
                Listing Title
              </label>
              <input
                id="cl-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Executive 2-Bedroom Loft in Gulberg III"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cl-desc" className="block text-xs font-semibold text-stone-700 mb-1">
                Description (minimum 20 characters)
              </label>
              <textarea
                id="cl-desc"
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe condition, specifications, handover procedure, and what makes this rental stand out..."
                className="w-full rounded-xl border border-stone-300 p-3.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cl-city" className="block text-xs font-semibold text-stone-700 mb-1">
                  City
                </label>
                <select
                  id="cl-city"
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
              <div>
                <label htmlFor="cl-area" className="block text-xs font-semibold text-stone-700 mb-1">
                  Neighborhood / Sector
                </label>
                <input
                  id="cl-area"
                  type="text"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="e.g., DHA Phase 6 / F-7"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="cl-address" className="block text-xs font-semibold text-stone-700 mb-1">
                Street Address / Handover Location
              </label>
              <input
                id="cl-address"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House / Plaza / Sector address"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-stone-900">Pricing, Capacity & Policies</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="cl-price" className="block text-xs font-semibold text-stone-700 mb-1">
                  Rental Price (PKR)
                </label>
                <input
                  id="cl-price"
                  type="number"
                  required
                  min={100}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="cl-period" className="block text-xs font-semibold text-stone-700 mb-1">
                  Billing Period
                </label>
                <select
                  id="cl-period"
                  value={pricePeriod}
                  onChange={(e) => setPricePeriod(e.target.value as PricePeriod)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                >
                  <option value="hour">Per Hour</option>
                  <option value="day">Per Day</option>
                  <option value="week">Per Week</option>
                  <option value="month">Per Month</option>
                </select>
              </div>
              <div>
                <label htmlFor="cl-deposit" className="block text-xs font-semibold text-stone-700 mb-1">
                  Security Deposit (PKR)
                </label>
                <input
                  id="cl-deposit"
                  type="number"
                  min={0}
                  value={securityDeposit}
                  onChange={(e) => setSecurityDeposit(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label htmlFor="cl-guests" className="block text-xs font-semibold text-stone-700 mb-1">
                  Max Guests / Units
                </label>
                <input
                  id="cl-guests"
                  type="number"
                  min={1}
                  value={maxGuests}
                  onChange={(e) => setMaxGuests(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <label className="mt-5 inline-flex items-center gap-2.5 text-sm font-medium text-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={instantBooking}
                  onChange={(e) => setInstantBooking(e.target.checked)}
                  className="rounded border-stone-300 text-[#FF385C]"
                />
                Allow Instant Booking (auto-confirm on checkout)
              </label>
            </div>

            <div>
              <label htmlFor="cl-features" className="block text-xs font-semibold text-stone-700 mb-1">
                Included Features (comma-separated)
              </label>
              <input
                id="cl-features"
                type="text"
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cl-rules" className="block text-xs font-semibold text-stone-700 mb-1">
                Rental Rules (comma-separated)
              </label>
              <input
                id="cl-rules"
                type="text"
                value={rulesText}
                onChange={(e) => setRulesText(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-stone-900">Review & Publish</h2>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 space-y-3 text-sm">
              <div className="flex gap-4">
                <img
                  src={catDef.image}
                  alt={catDef.name}
                  className="h-20 w-28 rounded-xl object-cover shrink-0"
                />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    {catDef.name} · {subcategory} · {city}
                  </p>
                  <h3 className="text-base font-bold text-stone-900 mt-0.5">{title}</h3>
                  <p className="font-mono font-bold text-[#FF385C] mt-1">
                    {formatCurrency(Number(price) || 0, 'PKR')} / {pricePeriod}
                  </p>
                </div>
              </div>
              <p className="text-stone-600 leading-relaxed">{description}</p>
              <p className="text-xs text-stone-500">
                Address: {address}, {area ? `${area}, ` : ''}
                {city} · Deposit: {formatCurrency(Number(securityDeposit) || 0, 'PKR')}
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-stone-100 pt-5">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              <ChevronLeft className="h-4 w-4" />
              Back
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              key="wizard-continue-btn"
              type="button"
              onClick={(e) => {
                e.preventDefault();
                if (validateStep(step + 1)) setStep((s) => s + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
            >
              Continue
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              key="wizard-publish-btn"
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#E31C5F] disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              {submitting ? 'Publishing...' : 'Publish Listing'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
