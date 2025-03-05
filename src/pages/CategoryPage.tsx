import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { apiRequest } from '../api/client';
import { CATEGORIES, CATEGORY_MAP, isValidCategory } from '../../shared/categories';
import type { CategorySlug, ListingDTO } from '../../shared/types';
import { ListingCard } from '../components/ListingCard';

export function CategoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const activeSlug: CategorySlug = slug && isValidCategory(slug) ? slug : 'property';
  const def = CATEGORY_MAP[activeSlug];

  const [selectedSub, setSelectedSub] = useState('');
  const [listings, setListings] = useState<ListingDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setSelectedSub('');
  }, [activeSlug]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ category: activeSlug });
    if (selectedSub) params.set('subcategory', selectedSub);

    apiRequest<{ listings: ListingDTO[] }>(`/api/v1/listings?${params.toString()}`)
      .then((res) => {
        if (active) setListings(res.listings);
      })
      .catch((err) => {
        if (active) {
          setListings([]);
          setError(err instanceof Error ? err.message : 'Unable to load category listings.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeSlug, selectedSub, reloadTick]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Category Navigation Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-3 border-b border-stone-200">
        {CATEGORIES.map((c) => (
          <Link
            key={c.slug}
            to={`/category/${c.slug}`}
            className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              c.slug === activeSlug
                ? 'bg-stone-900 text-white'
                : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            {c.name}
          </Link>
        ))}
      </div>

      {/* Category Editorial Banner */}
      <div className="mt-6 grid grid-cols-1 overflow-hidden rounded-2xl border border-stone-200 bg-white lg:grid-cols-12">
        <div className="p-6 sm:p-8 lg:col-span-7 flex flex-col justify-center">
          <Link
            to="/search"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-900 mb-3"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Marketplace Categories
          </Link>
          <h1 className="text-3xl font-extrabold text-stone-900">{def.name}</h1>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed max-w-xl">
            {def.description}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedSub('')}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                selectedSub === ''
                  ? 'border-[#FF385C] bg-[#FFF1F3] text-[#FF385C]'
                  : 'border-stone-200 text-stone-700 hover:bg-stone-50'
              }`}
            >
              All {def.name}
            </button>
            {def.subcategories.map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSelectedSub(sub)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                  selectedSub === sub
                    ? 'border-[#FF385C] bg-[#FFF1F3] text-[#FF385C]'
                    : 'border-stone-200 text-stone-700 hover:bg-stone-50'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        </div>
        <div className="aspect-[16/9] lg:aspect-auto lg:col-span-5 bg-stone-100">
          <img src={def.image} alt={def.name} className="h-full w-full object-cover" />
        </div>
      </div>

      {/* Filtered Listings */}
      <div className="mt-10">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-stone-900">
            {selectedSub ? `${selectedSub} in ${def.name}` : `Available in ${def.name}`} (
            {listings.length})
          </h2>
          <Link
            to="/create-listing"
            className="text-xs font-semibold text-[#FF385C] hover:underline"
          >
            + List your {def.name.toLowerCase()} item
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-80 rounded-2xl bg-stone-200/70 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-6 py-12 text-center space-y-3">
            <p className="text-sm font-semibold text-stone-900">{error}</p>
            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              className="rounded-xl bg-stone-900 px-5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
            >
              Retry
            </button>
          </div>
        ) : listings.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white px-6 py-14 text-center">
            <p className="text-base font-semibold text-stone-900">
              No listings yet under {selectedSub || def.name}.
            </p>
            <p className="mt-1 text-sm text-stone-600">
              Be the first verified host to list in this subcategory.
            </p>
            <Link
              to="/create-listing"
              className="mt-4 inline-block rounded-xl bg-[#FF385C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E31C5F]"
            >
              Create a Listing
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
