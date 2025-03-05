import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Check,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { CATEGORIES } from '../../shared/categories';
import type { ListingDTO } from '../../shared/types';
import { ListingCard } from '../components/ListingCard';
import { useI18n } from '../context/I18nContext';

export function HomePage() {
  const navigate = useNavigate();
  const { lang, t } = useI18n();

  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [featured, setFeatured] = useState<ListingDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [featuredError, setFeaturedError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFeaturedError(null);
    apiRequest<{ listings: ListingDTO[] }>('/api/v1/listings?featured=true&limit=6')
      .then((res) => {
        if (active) setFeatured(res.listings.slice(0, 6));
      })
      .catch((err) => {
        if (active) {
          setFeatured([]);
          setFeaturedError(err instanceof Error ? err.message : 'Unable to load featured listings.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (city.trim()) params.set('city', city.trim());
    if (category) params.set('category', category);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    navigate(`/search?${params.toString()}`);
  };

  return (
    <div>
      {/* Section 1: Editorial Storefront Hero */}
      <section className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#FF385C]">
                <ShieldCheck className="h-4 w-4" />
                <span>Verified Multi-Category Rentals · Pakistan</span>
              </div>

              <h1 className="text-4xl font-extrabold tracking-tight text-stone-900 sm:text-5xl lg:text-[54px] leading-[1.08]">
                {t('heroTitle1')}
                <span className="block text-[#FF385C]">{t('heroTitle2')}</span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg text-stone-600 leading-relaxed">
                {t('heroSubtitle')}
              </p>

              <div className="grid grid-cols-3 gap-4 pt-2 border-t border-stone-100 text-sm text-stone-700 max-w-lg">
                <div>
                  <span className="block font-mono text-base sm:text-xl font-bold text-stone-900 tabular-nums">
                    8 Categories
                  </span>
                  <span className="text-[11px] sm:text-xs text-stone-500">Strict taxonomy</span>
                </div>
                <div className="border-s border-stone-200 ps-3 sm:ps-4">
                  <span className="block font-mono text-base sm:text-xl font-bold text-stone-900 tabular-nums">
                    100% Escrow
                  </span>
                  <span className="text-[11px] sm:text-xs text-stone-500">JazzCash · Cards</span>
                </div>
                <div className="border-s border-stone-200 ps-3 sm:ps-4">
                  <span className="block font-mono text-base sm:text-xl font-bold text-stone-900 tabular-nums">
                    4.9 ★
                  </span>
                  <span className="text-[11px] sm:text-xs text-stone-500">Verified hosts</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-8 overflow-hidden rounded-2xl bg-stone-100 aspect-[4/3] shadow-sm">
                  <img
                    src="/src/assets/images/listing_islamabad_villa_1795779408248.jpg"
                    alt="Margalla View Poolside Villa in Islamabad"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="col-span-4 flex flex-col gap-3">
                  <div className="flex-1 overflow-hidden rounded-2xl bg-stone-100 shadow-sm">
                    <img
                      src="/src/assets/images/listing_toyota_fortuner_1795779411381.jpg"
                      alt="Executive SUV rental in Lahore"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex-1 overflow-hidden rounded-2xl bg-stone-100 shadow-sm">
                    <img
                      src="/src/assets/images/listing_karachi_yacht_1795779415798.jpg"
                      alt="Karachi Arabian Sea yacht charter"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Unified Search Bar */}
          <form
            onSubmit={handleSearchSubmit}
            className="mt-10 rounded-2xl border border-stone-200 bg-white p-3 shadow-lg shadow-stone-200/50"
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-center">
              <div className="md:col-span-4 flex items-center gap-2.5 rounded-xl px-3 py-2 focus-within:bg-stone-50">
                <MapPin className="h-4 w-4 text-stone-400 shrink-0" />
                <div className="w-full">
                  <label
                    htmlFor="hero-where"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    {t('searchWhere')}
                  </label>
                  <input
                    id="hero-where"
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={t('searchWherePlaceholder')}
                    className="w-full bg-transparent text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="md:col-span-3 flex items-center gap-2.5 rounded-xl px-3 py-2 md:border-l md:border-stone-200 focus-within:bg-stone-50">
                <Tag className="h-4 w-4 text-stone-400 shrink-0" />
                <div className="w-full">
                  <label
                    htmlFor="hero-category"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    {t('searchCategory')}
                  </label>
                  <select
                    id="hero-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full bg-transparent text-sm font-medium text-stone-900 focus:outline-none"
                  >
                    <option value="">{t('searchAllCategories')}</option>
                    {CATEGORIES.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {lang === 'ur' ? c.nameUr : c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="md:col-span-3 grid grid-cols-2 gap-2 md:border-l md:border-stone-200 md:pl-3">
                <div className="rounded-xl px-2 py-1.5 focus-within:bg-stone-50">
                  <label
                    htmlFor="hero-start"
                    className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    <Calendar className="h-3 w-3" />
                    {t('searchCheckIn')}
                  </label>
                  <input
                    id="hero-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-transparent text-xs font-medium text-stone-900 focus:outline-none"
                  />
                </div>
                <div className="rounded-xl px-2 py-1.5 focus-within:bg-stone-50">
                  <label
                    htmlFor="hero-end"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500"
                  >
                    {t('searchCheckOut')}
                  </label>
                  <input
                    id="hero-end"
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-transparent text-xs font-medium text-stone-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF385C] px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#E31C5F] transition-colors"
                >
                  <Search className="h-4 w-4" />
                  <span>{t('searchButton')}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* Section 2: Explore All 8 Categories */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
              {t('exploreCategories')}
            </h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Every listing is verified under strict category and subcategory standards.
            </p>
          </div>
          <Link
            to="/search"
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-stone-900 hover:text-[#FF385C]"
          >
            <span>Browse all</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:gap-6">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              to={`/category/${cat.slug}`}
              className="group overflow-hidden rounded-2xl border border-stone-200 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-stone-100">
                <img
                  src={cat.image}
                  alt={cat.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="p-3.5">
                <h3 className="text-sm font-semibold text-stone-900 group-hover:text-[#FF385C] transition-colors">
                  {lang === 'ur' ? cat.nameUr : cat.name}
                </h3>
                <p className="mt-0.5 text-xs text-stone-500 truncate">
                  {cat.subcategories.slice(0, 2).join(' · ')}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Section 3: Featured Listings */}
      <section className="border-y border-stone-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">
                {t('featuredListings')}
              </h2>
              <p className="mt-1.5 text-sm text-stone-600">
                Handpicked verified properties, vehicles, couture, production gear, and charters.
              </p>
            </div>
            <Link
              to="/search"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF385C] hover:underline"
            >
              <span>{t('seeAll')}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-80 rounded-2xl border border-stone-200 bg-stone-100 animate-pulse"
                />
              ))}
            </div>
          ) : featuredError ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-stone-900">{featuredError}</p>
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="rounded-xl bg-stone-900 px-5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
              >
                Retry
              </button>
            </div>
          ) : featured.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-10 text-center">
              <p className="text-sm text-stone-600">No featured rentals available yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Membership Tiers & Trust */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-stone-900">{t('plansTitle')}</h2>
          <p className="mt-2 text-sm text-stone-600">
            Start renting free today, or upgrade to Premium for 30-day listing visibility, full
            CNIC/biometric verification, and an ad-free experience.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-stone-200 bg-white p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-baseline justify-between">
                <h3 className="text-xl font-bold text-stone-900">Free Account</h3>
                <span className="font-mono text-2xl font-bold text-stone-900">Rs. 0</span>
              </div>
              <p className="mt-1 text-sm text-stone-500">Ideal for occasional renters and testing.</p>
              <ul className="mt-6 space-y-3 text-sm text-stone-700">
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                  Browse and book across all 8 categories
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                  Publish listings active for 48 hours
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                  Direct messaging & escrow payment protection
                </li>
                <li className="flex items-center gap-2.5 text-stone-400">
                  <span className="h-4 w-4 text-center font-bold">—</span>
                  Includes marketplace announcements · No verified badge
                </li>
              </ul>
            </div>
            <Link
              to="/register"
              className="mt-8 block rounded-xl border border-stone-300 py-3 text-center text-sm font-semibold text-stone-900 hover:bg-stone-50 transition-colors"
            >
              Create Free Account
            </Link>
          </div>

          <div className="rounded-2xl border-2 border-stone-900 bg-stone-900 text-white p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-baseline justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-rose-400" />
                  <h3 className="text-xl font-bold">MyRental Premium</h3>
                </div>
                <span className="font-mono text-2xl font-bold tabular-nums">
                  Rs. 500<span className="font-sans text-xs font-normal text-stone-400">/mo</span>
                </span>
              </div>
              <p className="mt-1 text-sm text-stone-300">
                Or $7.99/mo USD · Built for frequent renters and serious hosts.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-stone-200">
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-rose-400 shrink-0" />
                  100% Ad-free experience across every page
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-rose-400 shrink-0" />
                  Full CNIC, biometric & face verification badge
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-rose-400 shrink-0" />
                  30-day listing duration & featured placement boost
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 text-rose-400 shrink-0" />
                  Priority 24/7 dispute resolution & support desk
                </li>
              </ul>
            </div>
            <Link
              to="/subscription"
              className="mt-8 block rounded-xl bg-[#FF385C] py-3 text-center text-sm font-semibold text-white hover:bg-[#E31C5F] transition-colors"
            >
              Upgrade to Premium
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
