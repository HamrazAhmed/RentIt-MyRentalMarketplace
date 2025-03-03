import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { AdDTO } from '../../shared/types';

export function AdBanner() {
  const { user } = useAuth();
  const [ad, setAd] = useState<AdDTO | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (user?.accountType === 'paid') {
      setAd(null);
      return;
    }
    let mounted = true;
    apiRequest<{ showAds: boolean; ads: AdDTO[] }>('/api/ad-display')
      .then((res) => {
        if (mounted && res.showAds && res.ads.length > 0) {
          setAd(res.ads[0]);
        } else if (mounted) {
          setAd(null);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [user?.accountType]);

  if (!ad || dismissed || user?.accountType === 'paid') return null;

  return (
    <div className="border-b border-stone-200 bg-stone-900 text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2 text-xs sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold uppercase tracking-wider text-rose-300">
            {ad.sponsor}
          </span>
          <span className="text-stone-200">{ad.title} — {ad.tagline}</span>
          <Link
            to={ad.ctaUrl}
            className="font-semibold text-white underline underline-offset-4 hover:text-rose-200"
          >
            {ad.ctaLabel}
          </Link>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss announcement banner"
          className="text-stone-400 hover:text-white shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
