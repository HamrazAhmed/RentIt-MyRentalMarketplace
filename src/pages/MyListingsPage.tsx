import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Eye, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { CATEGORY_MAP } from '../../shared/categories';
import { formatCurrency } from '../../shared/pricing';
import { hasPermission } from '../../shared/rbac';
import type { ListingDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function MyListingsPage() {
  const { user, enableHosting } = useAuth();
  const { showToast, confirmAction } = useToast();
  const [listings, setListings] = useState<ListingDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canHost = Boolean(user && hasPermission(user.role, 'createListing'));

  const loadListings = () => {
    if (!user || !canHost) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    apiRequest<{ listings: ListingDTO[] }>('/api/v1/listings/mine')
      .then((res) => setListings(res.listings))
      .catch((err) => {
        setListings([]);
        setError(err instanceof Error ? err.message : 'Unable to load your listings.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadListings();
  }, [user?.id, user?.role]);

  const toggleStatus = async (listing: ListingDTO) => {
    const nextStatus = listing.status === 'active' ? 'paused' : 'active';
    try {
      const res = await apiRequest<{ listing: ListingDTO }>(
        `/api/listings/${listing.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setListings((prev) => prev.map((l) => (l.id === listing.id ? res.listing : l)));
      showToast(
        nextStatus === 'active' ? 'Listing is now live.' : 'Listing paused.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleDelete = async (listing: ListingDTO) => {
    const ok = await confirmAction({
      title: `Archive "${listing.title}"?`,
      message: 'This listing will be removed from public search results immediately.',
      confirmLabel: 'Archive Listing',
      destructive: true,
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/listings/${listing.id}`, { method: 'DELETE' });
      setListings((prev) => prev.filter((l) => l.id !== listing.id));
      showToast('Listing archived.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete listing.', 'error');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-stone-900">Sign in to manage your listings.</p>
        <Link
          to="/login?redirect=/my-listings"
          className="mt-4 inline-block rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white"
        >
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">My Listings</h1>
          <p className="mt-1 text-sm text-stone-600">
            Manage availability, pause listings, and monitor views across your catalog.
          </p>
        </div>
        <Link
          to="/create-listing"
          className="inline-flex items-center gap-2 rounded-xl bg-[#FF385C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E31C5F]"
        >
          <Plus className="h-4 w-4" />
          New Listing
        </Link>
      </div>

      {!canHost ? (
        <div className="rounded-2xl border border-stone-200 bg-white px-6 py-16 text-center space-y-3">
          <p className="text-lg font-bold text-stone-900">Host mode is not enabled yet</p>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            Activate Dual Role hosting in one click to publish and manage your own listings.
          </p>
          <button
            type="button"
            onClick={async () => {
              try {
                await enableHosting();
                showToast('Host privileges activated!', 'success');
              } catch (err) {
                showToast(err instanceof Error ? err.message : 'Could not enable hosting.', 'error');
              }
            }}
            className="mt-2 rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#E31C5F]"
          >
            Activate Host Mode
          </button>
        </div>
      ) : loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-32 rounded-2xl bg-stone-200/70 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 px-6 py-12 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="text-sm font-semibold text-stone-900">{error}</p>
          <button
            type="button"
            onClick={loadListings}
            className="rounded-xl bg-stone-900 px-5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
          >
            Retry
          </button>
        </div>
      ) : listings.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white px-6 py-16 text-center">
          <p className="text-lg font-bold text-stone-900">You haven’t published any listings yet</p>
          <p className="mt-1 text-sm text-stone-600">
            Start earning by listing properties, vehicles, equipment, or specialty services.
          </p>
          <Link
            to="/create-listing"
            className="mt-5 inline-block rounded-xl bg-stone-900 px-6 py-2.5 text-sm font-semibold text-white"
          >
            Create your first listing
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {listings.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 rounded-2xl border border-stone-200 bg-white p-5"
            >
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src={item.images[0] || CATEGORY_MAP[item.category].image}
                  alt={item.title}
                  className="h-20 w-28 rounded-xl object-cover shrink-0 bg-stone-100"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span
                      className={
                        item.status === 'active' ? 'text-emerald-700' : 'text-amber-700'
                      }
                    >
                      {item.status.toUpperCase()}
                    </span>
                    <span className="text-stone-300">·</span>
                    <span className="text-stone-500">
                      {CATEGORY_MAP[item.category].name} · {item.location.city}
                    </span>
                  </div>
                  <Link
                    to={`/listing/${item.id}`}
                    className="mt-1 block truncate text-base font-bold text-stone-900 hover:text-[#FF385C]"
                  >
                    {item.title}
                  </Link>
                  <div className="mt-1 flex items-center gap-4 text-xs text-stone-500">
                    <span className="font-mono font-semibold text-stone-900">
                      {formatCurrency(item.price, item.currency)}/{item.pricePeriod}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" /> {item.views} views
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleStatus(item)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                >
                  {item.status === 'active' ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      Activate
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item)}
                  aria-label={`Archive ${item.title}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Archive
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
