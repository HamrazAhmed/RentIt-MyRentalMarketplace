import { Link } from 'react-router-dom';
import { ShieldCheck, Star, Zap } from 'lucide-react';
import { CATEGORY_MAP } from '../../shared/categories';
import { formatCurrency } from '../../shared/pricing';
import type { ListingDTO } from '../../shared/types';

export function ListingCard({
  listing,
  layout = 'grid',
}: {
  listing: ListingDTO;
  layout?: 'grid' | 'list';
}) {
  const categoryDef = CATEGORY_MAP[listing.category];
  const cover = listing.images[0] || categoryDef?.image;

  if (layout === 'list') {
    return (
      <Link
        to={`/listing/${listing.id}`}
        className="group flex flex-col sm:flex-row overflow-hidden rounded-2xl border border-stone-200 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
      >
        <div className="relative aspect-[4/3] sm:w-72 shrink-0 overflow-hidden bg-stone-100">
          <img
            src={cover}
            alt={listing.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-103"
          />
          {listing.instantBooking && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-md bg-white/95 px-2 py-1 text-[11px] font-semibold text-stone-900 shadow-sm">
              <Zap className="h-3 w-3 text-[#FF385C]" />
              Instant
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col justify-between p-5">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs font-medium uppercase tracking-wider text-stone-500">
              <span>
                {categoryDef?.name ?? listing.category} · {listing.location.city}
              </span>
              {listing.reviewCount > 0 && (
                <span className="inline-flex items-center gap-1 text-stone-800 normal-case tracking-normal font-semibold">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {listing.rating.toFixed(1)}
                  <span className="text-stone-400 font-normal">({listing.reviewCount})</span>
                </span>
              )}
            </div>
            <h3 className="mt-1.5 text-lg font-semibold text-stone-900 group-hover:text-[#FF385C] transition-colors">
              {listing.title}
            </h3>
            <p className="mt-2 line-clamp-2 text-sm text-stone-600 leading-relaxed">
              {listing.description}
            </p>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3.5">
            <span className="inline-flex items-center gap-1.5 text-xs text-stone-600">
              {listing.ownerVerified && <ShieldCheck className="h-4 w-4 text-emerald-600" />}
              {listing.ownerName}
            </span>
            <p className="font-mono text-base font-semibold text-stone-900 tabular-nums">
              {formatCurrency(listing.price, listing.currency)}
              <span className="font-sans text-xs font-normal text-stone-500">
                /{listing.pricePeriod}
              </span>
            </p>
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={`/listing/${listing.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
        <img
          src={cover}
          alt={listing.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-103"
        />
        {listing.instantBooking && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-md bg-white/95 px-2 py-1 text-[11px] font-semibold text-stone-900 shadow-sm">
            <Zap className="h-3 w-3 text-[#FF385C]" />
            Instant
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
            <span className="truncate">
              {categoryDef?.name ?? listing.category} · {listing.location.city}
            </span>
            {listing.reviewCount > 0 && (
              <span className="inline-flex items-center gap-1 text-stone-900 normal-case tracking-normal text-xs font-semibold shrink-0">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {listing.rating.toFixed(1)}
              </span>
            )}
          </div>
          <h3 className="mt-1.5 line-clamp-2 text-[15px] font-semibold leading-snug text-stone-900 group-hover:text-[#FF385C] transition-colors">
            {listing.title}
          </h3>
        </div>

        <div className="mt-4 flex items-baseline justify-between border-t border-stone-100 pt-3">
          <span className="inline-flex items-center gap-1 text-xs text-stone-500 truncate">
            {listing.ownerVerified && (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            )}
            <span className="truncate">{listing.subcategory}</span>
          </span>
          <p className="font-mono text-[15px] font-semibold text-stone-900 tabular-nums shrink-0">
            {formatCurrency(listing.price, listing.currency)}
            <span className="font-sans text-xs font-normal text-stone-500">
              /{listing.pricePeriod}
            </span>
          </p>
        </div>
      </div>
    </Link>
  );
}
