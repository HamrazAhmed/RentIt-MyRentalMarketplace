import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck,
  DollarSign,
  Home,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatCurrency } from '../../shared/pricing';
import { canSwitchRole } from '../../shared/rbac';
import type { BookingDTO, UserDTO } from '../../shared/types';
import { AdminConsole } from '../components/AdminConsole';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface DashboardSummary {
  renterStats: {
    totalBookings: number;
    upcomingBookings: number;
    completedBookings: number;
    totalSpent: number;
  };
  ownerStats: {
    totalListings: number;
    activeListings: number;
    pendingRequests: number;
    totalBookings: number;
    totalEarned: number;
    totalViews: number;
  };
  recentRenterBookings: BookingDTO[];
  recentOwnerBookings: BookingDTO[];
  adminStats: {
    totalUsers: number;
    verifiedUsers: number;
    paidUsers: number;
    totalListings: number;
    totalBookings: number;
    grossVolume: number;
    openDisputes: number;
    recentUsers: UserDTO[];
  } | null;
}

export function DashboardPage() {
  const { user, switchRole, enableHosting } = useAuth();
  const { showToast } = useToast();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    apiRequest<DashboardSummary>('/api/v1/dashboard/summary')
      .then((res) => setSummary(res))
      .catch((err) => {
        setSummary(null);
        setError(err instanceof Error ? err.message : 'Unable to load dashboard summary.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadSummary();
  }, [user?.id, user?.activeRole]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-stone-900">Sign in to view your dashboard.</p>
        <Link
          to="/login?redirect=/dashboard"
          className="mt-4 inline-block rounded-xl bg-[#FF385C] px-6 py-2.5 text-sm font-semibold text-white"
        >
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
            {user.activeRole} Workspace · {user.accountType.toUpperCase()} TIER
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-stone-900">
            Welcome back, {user.firstName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canSwitchRole(user.role) && user.role !== 'admin' ? (
            <button
              type="button"
              onClick={async () => {
                try {
                  await switchRole(user.activeRole === 'owner' ? 'renter' : 'owner');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Could not switch workspace.', 'error');
                }
              }}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
            >
              Switch to {user.activeRole === 'owner' ? 'Renter View' : 'Host View'}
            </button>
          ) : user.role === 'renter' ? (
            <button
              type="button"
              onClick={async () => {
                try {
                  await enableHosting();
                  showToast('Host workspace enabled!', 'success');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Could not enable hosting.', 'error');
                }
              }}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
            >
              Enable Host Mode
            </button>
          ) : null}
          <Link
            to="/create-listing"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FF385C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#E31C5F]"
          >
            <Plus className="h-4 w-4" />
            Create Listing
          </Link>
        </div>
      </div>

      {/* Quick Workspace Links */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { to: '/my-listings', label: 'Manage Listings' },
          { to: '/my-bookings', label: 'All Bookings' },
          { to: '/messages', label: 'Inbox Messages' },
          { to: '/verification', label: 'ID Verification' },
        ].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs font-semibold text-stone-800 hover:border-stone-400 transition-colors"
          >
            <span>{item.label}</span>
            <ArrowRight className="h-3.5 w-3.5 text-stone-400 rtl:rotate-180" aria-hidden="true" />
          </Link>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-stone-200/70 animate-pulse" />
          ))}
        </div>
      ) : error || !summary ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-8 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="text-sm font-semibold text-stone-900">
            {error || 'Unable to load dashboard analytics.'}
          </p>
          <button
            type="button"
            onClick={loadSummary}
            className="rounded-xl bg-stone-900 px-5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
          >
            Retry
          </button>
        </div>
      ) : user.role === 'admin' || user.activeRole === 'admin' ? (
        <AdminConsole />
      ) : user.activeRole === 'owner' ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Host Earnings
              </p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-stone-900 tabular-nums">
                {formatCurrency(summary.ownerStats.totalEarned, 'PKR')}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Active Listings
              </p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-stone-900">
                {summary.ownerStats.activeListings}{' '}
                <span className="text-sm font-normal text-stone-400">
                  / {summary.ownerStats.totalListings}
                </span>
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Pending Requests
              </p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-[#FF385C]">
                {summary.ownerStats.pendingRequests}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Total Listing Views
              </p>
              <p className="mt-2 font-mono text-2xl font-extrabold text-stone-900">
                {summary.ownerStats.totalViews}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-stone-900">Recent Incoming Bookings</h2>
              <Link
                to="/my-bookings"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF385C]"
              >
                Manage all <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
            {summary.recentOwnerBookings.length === 0 ? (
              <p className="text-sm text-stone-500">No host booking requests yet.</p>
            ) : (
              <div className="divide-y divide-stone-100">
                {summary.recentOwnerBookings.map((b) => (
                  <div key={b.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-stone-900">{b.listingTitle}</p>
                      <p className="text-xs text-stone-500">
                        {b.renterName} · {b.startDate} → {b.endDate}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="font-mono font-bold text-stone-900">
                        {formatCurrency(b.subtotal, b.currency)}
                      </p>
                      <p className="text-[11px] font-semibold uppercase text-stone-500">{b.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <CalendarCheck className="h-5 w-5 text-stone-400" />
              <p className="mt-3 font-mono text-2xl font-extrabold text-stone-900">
                {summary.renterStats.upcomingBookings}
              </p>
              <p className="text-xs text-stone-500">Upcoming Bookings</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <ShieldCheck className="h-5 w-5 text-stone-400" />
              <p className="mt-3 font-mono text-2xl font-extrabold text-stone-900">
                {summary.renterStats.completedBookings}
              </p>
              <p className="text-xs text-stone-500">Completed Rentals</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <DollarSign className="h-5 w-5 text-stone-400" />
              <p className="mt-3 font-mono text-2xl font-extrabold text-stone-900 tabular-nums">
                {formatCurrency(summary.renterStats.totalSpent, 'PKR')}
              </p>
              <p className="text-xs text-stone-500">Total Escrow Spend</p>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-stone-900">Your Recent Bookings</h2>
              <Link
                to="/my-bookings"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF385C]"
              >
                View all <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
            {summary.recentRenterBookings.length === 0 ? (
              <p className="text-sm text-stone-500">
                No bookings yet. Explore listings to plan your next rental.
              </p>
            ) : (
              <div className="divide-y divide-stone-100">
                {summary.recentRenterBookings.map((b) => (
                  <div key={b.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <div>
                      <p className="font-semibold text-stone-900">{b.listingTitle}</p>
                      <p className="text-xs text-stone-500">
                        {b.startDate} → {b.endDate} · {b.listingCity}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="font-mono font-bold text-stone-900">
                        {formatCurrency(b.totalAmount, b.currency)}
                      </p>
                      <p className="text-[11px] font-semibold uppercase text-emerald-700">
                        {b.status}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
