import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Grid3X3,
  List,
  Map as MapIcon,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { CATEGORIES, CATEGORY_MAP, PAKISTAN_CITIES } from '../../shared/categories';
import { formatCurrency } from '../../shared/pricing';
import type { CategorySlug, ListingDTO } from '../../shared/types';
import { ListingCard } from '../components/ListingCard';

interface SearchMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [subcategory, setSubcategory] = useState(searchParams.get('subcategory') || '');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [startDate, setStartDate] = useState(searchParams.get('startDate') || '');
  const [endDate, setEndDate] = useState(searchParams.get('endDate') || '');
  const [instantOnly, setInstantOnly] = useState(searchParams.get('instantBooking') === 'true');
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');
  const [page, setPage] = useState(Math.max(1, Number(searchParams.get('page')) || 1));
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'map'>('grid');
  const [selectedMapListingId, setSelectedMapListingId] = useState<string | null>(null);

  const [listings, setListings] = useState<ListingDTO[]>([]);
  const [meta, setMeta] = useState<SearchMeta>({ page: 1, limit: 6, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const subcategories = useMemo(() => {
    if (!category || !(category in CATEGORY_MAP)) return [];
    return CATEGORY_MAP[category as CategorySlug].subcategories;
  }, [category]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (city.trim()) params.set('city', city.trim());
    if (category) params.set('category', category);
    if (subcategory) params.set('subcategory', subcategory);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (startDate && endDate && endDate > startDate) {
      params.set('startDate', startDate);
      params.set('endDate', endDate);
    }
    if (instantOnly) params.set('instantBooking', 'true');
    if (sort) params.set('sort', sort);
    if (page > 1) params.set('page', String(page));
    setSearchParams(params, { replace: true });

    const apiParams = new URLSearchParams(params);
    apiParams.set('page', String(page));
    apiParams.set('limit', viewMode === 'map' ? '24' : '6');

    let active = true;
    setLoading(true);
    setError(null);
    apiRequest<{ listings: ListingDTO[]; total?: number; meta?: SearchMeta }>(
      `/api/v1/listings?${apiParams.toString()}`
    )
      .then((res) => {
        if (active) {
          setListings(res.listings);
          setMeta(
            res.meta ?? {
              page,
              limit: 6,
              total: res.total ?? res.listings.length,
              totalPages: 1,
            }
          );
          if (res.listings.length > 0) {
            setSelectedMapListingId((prev) =>
              prev && res.listings.some((l) => l.id === prev) ? prev : res.listings[0].id
            );
          }
        }
      })
      .catch((err) => {
        if (active) {
          setListings([]);
          setError(err instanceof Error ? err.message : 'Unable to load listings right now.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    q,
    city,
    category,
    subcategory,
    minPrice,
    maxPrice,
    startDate,
    endDate,
    instantOnly,
    sort,
    page,
    viewMode,
    reloadTick,
  ]);

  const clearFilters = () => {
    setQ('');
    setCity('');
    setCategory('');
    setSubcategory('');
    setMinPrice('');
    setMaxPrice('');
    setStartDate('');
    setEndDate('');
    setInstantOnly(false);
    setSort('newest');
    setPage(1);
  };

  const selectedMapListing =
    listings.find((l) => l.id === selectedMapListingId) || listings[0] || null;

  // Map projection helper for Pakistan lat/lng bounds (lat 23.5..37, lng 61..77.5)
  const projectPoint = (lat: number, lng: number) => {
    const x = ((lng - 62) / (77 - 62)) * 84 + 8;
    const y = ((36.5 - lat) / (36.5 - 23.8)) * 84 + 8;
    return {
      left: `${Math.min(92, Math.max(8, x))}%`,
      top: `${Math.min(90, Math.max(10, y))}%`,
    };
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Filter Bar */}
      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-4 relative">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, feature, or keyword..."
              aria-label="Search keywords"
              className="w-full rounded-xl border border-stone-200 py-2.5 ps-10 pe-3 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by city"
              className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
            >
              <option value="">All Cities</option>
              {PAKISTAN_CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setSubcategory('');
                setPage(1);
              }}
              aria-label="Filter by category"
              className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm text-stone-900 focus:border-stone-900 focus:outline-none"
            >
              <option value="">All 8 Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={subcategory}
              disabled={subcategories.length === 0}
              onChange={(e) => {
                setSubcategory(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by subcategory"
              className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm text-stone-900 disabled:bg-stone-50 disabled:text-stone-400 focus:border-stone-900 focus:outline-none"
            >
              <option value="">All Subcategories</option>
              {subcategories.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-stone-100 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-stone-600">
              <SlidersHorizontal className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
              <span>Price (PKR):</span>
              <input
                type="number"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
                placeholder="Min"
                aria-label="Minimum price"
                className="w-24 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-mono"
              />
              <span>–</span>
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                placeholder="Max"
                aria-label="Maximum price"
                className="w-24 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-mono"
              />
            </div>

            <div className="flex items-center gap-2 text-xs text-stone-600">
              <span>Available:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                aria-label="Available start date"
                className="rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
              />
              <span>→</span>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                aria-label="Available end date"
                className="rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={instantOnly}
                onChange={(e) => {
                  setInstantOnly(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-stone-300 text-[#FF385C] focus:ring-[#FF385C]"
              />
              Instant Booking only
            </label>

            {(q || city || category || minPrice || maxPrice || startDate || endDate || instantOnly) && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF385C] hover:underline"
              >
                <X className="h-3.5 w-3.5" />
                Reset filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort listings"
              className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-800"
            >
              <option value="newest">Newest first</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </select>

            <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                className={`rounded-md p-1.5 ${
                  viewMode === 'grid' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                }`}
              >
                <Grid3X3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                className={`rounded-md p-1.5 ${
                  viewMode === 'list' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                }`}
              >
                <List className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                aria-label="Map view"
                className={`rounded-md p-1.5 ${
                  viewMode === 'map' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                }`}
              >
                <MapIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="mt-6 mb-5 flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold text-stone-900">
          {loading
            ? 'Searching marketplace...'
            : `${meta.total} ${meta.total === 1 ? 'listing' : 'listings'} available`}
          {city ? ` in ${city}` : ''}
        </h1>
        {!loading && !error && meta.totalPages > 1 && viewMode !== 'map' && (
          <span className="text-xs font-medium text-stone-500">
            Page {meta.page} of {meta.totalPages}
          </span>
        )}
      </div>

      {/* Results Display */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-80 rounded-2xl bg-stone-200/70 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-6 py-12 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="text-base font-semibold text-stone-900">{error}</p>
          <button
            type="button"
            onClick={() => setReloadTick((t) => t + 1)}
            className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
          >
            Retry Search
          </button>
        </div>
      ) : listings.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white px-6 py-16 text-center">
          <p className="text-lg font-semibold text-stone-900">No matching rentals found</p>
          <p className="mt-1.5 text-sm text-stone-600">
            Try clearing a filter or exploring another city across Pakistan.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-5 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
          >
            Show all listings
          </button>
        </div>
      ) : viewMode === 'map' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 relative h-[520px] overflow-hidden rounded-2xl border border-stone-200 bg-[#F3F4F1]">
            <div
              className="absolute inset-0 opacity-40"
              style={{
                backgroundImage:
                  'radial-gradient(#A8A29E 1px, transparent 1px)',
                backgroundSize: '24px 24px',
              }}
            />
            <div className="absolute left-4 top-4 rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-stone-700 shadow-sm border border-stone-200">
              Pakistan Rental Map · Click a price pin to inspect
            </div>
            {listings.map((item) => {
              const pos = projectPoint(item.location.lat, item.location.lng);
              const isSelected = selectedMapListing?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedMapListingId(item.id)}
                  style={{ left: pos.left, top: pos.top }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-lg px-2.5 py-1 font-mono text-xs font-bold shadow-md transition-transform ${
                    isSelected
                      ? 'z-20 scale-110 bg-[#FF385C] text-white'
                      : 'z-10 bg-white text-stone-900 border border-stone-300 hover:scale-105'
                  }`}
                >
                  {formatCurrency(item.price, item.currency)}
                </button>
              );
            })}
            <div className="absolute bottom-4 left-4 flex flex-wrap gap-2">
              {['Lahore', 'Islamabad', 'Karachi'].map((cName) => (
                <button
                  key={cName}
                  type="button"
                  onClick={() => setCity(city === cName ? '' : cName)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium border ${
                    city === cName
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-white text-stone-700'
                  }`}
                >
                  <MapPin className="h-3 w-3" />
                  {cName}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4 max-h-[520px] overflow-y-auto pr-1">
            {selectedMapListing && (
              <div className="rounded-2xl border-2 border-[#FF385C] bg-white p-4 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF385C] mb-2">
                  Selected Pin · {selectedMapListing.location.city}
                </p>
                <div className="flex gap-3">
                  <img
                    src={selectedMapListing.images[0]}
                    alt={selectedMapListing.title}
                    className="h-24 w-28 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-stone-900 line-clamp-2">
                      {selectedMapListing.title}
                    </h3>
                    <p className="mt-1 font-mono text-sm font-bold text-stone-900">
                      {formatCurrency(selectedMapListing.price, selectedMapListing.currency)}/
                      {selectedMapListing.pricePeriod}
                    </p>
                    <Link
                      to={`/listing/${selectedMapListing.id}`}
                      className="mt-2 inline-block text-xs font-semibold text-[#FF385C] hover:underline"
                    >
                      View listing details →
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {listings.map((item) => (
              <ListingCard key={item.id} listing={item} layout="list" />
            ))}
          </div>
        </div>
      ) : viewMode === 'list' ? (
        <div className="space-y-4">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} layout="list" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}

      {/* Server-Backed Pagination */}
      {!loading && !error && viewMode !== 'map' && meta.totalPages > 1 && (
        <nav
          aria-label="Search results pagination"
          className="mt-10 flex items-center justify-center gap-2"
        >
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </button>
          {Array.from({ length: meta.totalPages }, (_, i) => i + 1).map((pNum) => (
            <button
              key={pNum}
              type="button"
              onClick={() => setPage(pNum)}
              aria-current={pNum === page ? 'page' : undefined}
              className={`h-9 w-9 rounded-xl text-xs font-bold transition-colors ${
                pNum === page
                  ? 'bg-stone-900 text-white'
                  : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              {pNum}
            </button>
          ))}
          <button
            type="button"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </button>
        </nav>
      )}
    </div>
  );
}
