import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  DollarSign,
  Home,
  Paperclip,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { formatCurrency } from '../../shared/pricing';
import type {
  AdminAuditLogDTO,
  BookingDTO,
  DisputeDTO,
  DisputeEvidenceDTO,
  ListingDTO,
  PaymentDTO,
  UserDTO,
} from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface AdminOverviewData {
  metrics: {
    totalUsers: number;
    suspendedUsers: number;
    pendingVerifications: number;
    activeListings: number;
    totalListings: number;
    totalBookings: number;
    grossVolume: number;
    pendingRefunds: number;
    openDisputes: number;
    emailProvider: string;
  };
  users: UserDTO[];
  listings: ListingDTO[];
  bookings: BookingDTO[];
  payments: PaymentDTO[];
  disputes: DisputeDTO[];
  auditLogs: AdminAuditLogDTO[];
}

type AdminTab =
  | 'overview'
  | 'users'
  | 'verifications'
  | 'listings'
  | 'payments'
  | 'disputes'
  | 'audit';

export function AdminConsole() {
  const { user: currentAdmin } = useAuth();
  const { showToast, confirmAction } = useToast();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Refund modal state
  const [refundTarget, setRefundTarget] = useState<PaymentDTO | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundRef, setRefundRef] = useState('');

  // Dispute resolution notes keyed by dispute ID
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [lightboxEvidence, setLightboxEvidence] = useState<DisputeEvidenceDTO | null>(null);

  useEffect(() => {
    if (!lightboxEvidence) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxEvidence(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxEvidence]);

  const loadOverview = () => {
    setLoading(true);
    setError(null);
    apiRequest<AdminOverviewData>('/api/v1/admin/overview')
      .then((res) => setData(res))
      .catch((err) => {
        setData(null);
        setError(err instanceof Error ? err.message : 'Unable to load admin console.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && refundTarget) {
        setRefundTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [refundTarget]);

  const handleToggleSuspend = async (target: UserDTO) => {
    const nextSuspended = !target.suspended;
    const confirmed = await confirmAction({
      title: `${nextSuspended ? 'Suspend' : 'Reactivate'} ${target.firstName} ${target.lastName}?`,
      message: nextSuspended
        ? 'All active sessions for this user will be immediately revoked and sign-in will be blocked.'
        : 'This account will regain full access to MyRental Marketplace.',
      confirmLabel: nextSuspended ? 'Suspend Account' : 'Reactivate Account',
      destructive: nextSuspended,
    });
    if (!confirmed) return;

    setBusyId(target.id);
    try {
      await apiRequest(`/api/v1/admin/users/${target.id}/suspend`, {
        method: 'PATCH',
        body: JSON.stringify({
          suspended: nextSuspended,
          reason: nextSuspended
            ? 'Suspended by administrator during trust & safety review.'
            : 'Reinstated after administrator review.',
        }),
      });
      showToast(
        nextSuspended ? `${target.email} has been suspended.` : `${target.email} has been reactivated.`,
        'success'
      );
      loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update user status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerificationDecision = async (target: UserDTO, decision: 'approve' | 'reject') => {
    setBusyId(target.id);
    try {
      await apiRequest(`/api/v1/admin/users/${target.id}/verification`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          note:
            decision === 'approve'
              ? 'CNIC and identity profile verified by admin.'
              : 'Submitted verification documents were incomplete. Please re-submit.',
        }),
      });
      showToast(
        decision === 'approve'
          ? `Approved verification for ${target.firstName} ${target.lastName}.`
          : `Rejected verification for ${target.firstName} ${target.lastName}.`,
        'success'
      );
      loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification action failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleModerateListing = async (
    listing: ListingDTO,
    action: 'activate' | 'pause' | 'remove'
  ) => {
    if (action === 'remove') {
      const ok = await confirmAction({
        title: `Remove listing "${listing.title}"?`,
        message: 'This soft-deletes the listing from the marketplace and logs an audit entry.',
        confirmLabel: 'Remove Listing',
        destructive: true,
      });
      if (!ok) return;
    }

    setBusyId(listing.id);
    try {
      await apiRequest(`/api/v1/admin/listings/${listing.id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({
          action,
          reason: `Moderated (${action}) via Admin Console.`,
        }),
      });
      showToast(`Listing "${listing.title}" updated (${action}).`, 'success');
      loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Listing moderation failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openRefundModal = (payment: PaymentDTO) => {
    setRefundTarget(payment);
    setRefundAmount(String(payment.refundAmount ?? payment.amount));
    setRefundReason(payment.refundReason || 'Approved refund per cancellation / dispute policy');
    setRefundRef('');
  };

  const handleProcessRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setBusyId(refundTarget.id);
    try {
      await apiRequest(`/api/v1/admin/payments/${refundTarget.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(refundAmount),
          reason: refundReason,
          ...(refundRef.trim() ? { refundRef: refundRef.trim() } : {}),
        }),
      });
      showToast(`Refund processed for ${refundTarget.transactionRef}.`, 'success');
      setRefundTarget(null);
      loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Refund failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveDispute = async (dispute: DisputeDTO) => {
    const note =
      resolutionNotes[dispute.id]?.trim() ||
      'Reviewed evidence from both parties and resolved per MyRental Trust & Safety policy.';
    setBusyId(dispute.id);
    try {
      await apiRequest(`/api/v1/disputes/${dispute.id}/resolve`, {
        method: 'PATCH',
        body: JSON.stringify({ note }),
      });
      showToast(`Dispute #${dispute.id} resolved and logged.`, 'success');
      loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not resolve dispute.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleExpireStale = async () => {
    setBusyId('expire-stale');
    try {
      const res = await apiRequest<{ expiredCount: number }>('/api/v1/admin/bookings/expire-stale', {
        method: 'POST',
      });
      showToast(`Expiry sweep complete (${res.expiredCount} stale booking(s) expired).`, 'info');
      loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Expiry sweep failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-stone-200/70 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-stone-200/60 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-8 text-center space-y-3">
        <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
        <p className="text-sm font-semibold text-stone-900">
          {error || 'Unable to load admin operations console.'}
        </p>
        <button
          type="button"
          onClick={loadOverview}
          className="rounded-xl bg-stone-900 px-5 py-2 text-xs font-semibold text-white hover:bg-stone-800"
        >
          Retry
        </button>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'users', label: 'Users', count: data.users.length },
    { id: 'verifications', label: 'Verifications', count: data.metrics.pendingVerifications },
    { id: 'listings', label: 'Listings', count: data.listings.length },
    { id: 'payments', label: 'Bookings & Refunds', count: data.metrics.pendingRefunds },
    { id: 'disputes', label: 'Disputes', count: data.metrics.openDisputes },
    { id: 'audit', label: 'Audit Trail', count: data.auditLogs.length },
  ];

  const verificationQueue = data.users.filter((u) => u.role !== 'admin');

  return (
    <div className="space-y-6">
      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label="Admin management sections"
        className="flex flex-wrap items-center gap-2 border-b border-stone-200 pb-3"
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === item.id
                ? 'bg-stone-900 text-white'
                : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono ${
                  tab === item.id ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-600'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        ))}

        <button
          type="button"
          onClick={loadOverview}
          aria-label="Refresh admin console data"
          className="ms-auto inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <Users className="h-5 w-5 text-stone-400" />
              <p className="mt-3 font-mono text-2xl font-bold text-stone-900">
                {data.metrics.totalUsers}
              </p>
              <p className="text-xs text-stone-500">
                Accounts ({data.metrics.suspendedUsers} suspended · {data.metrics.pendingVerifications} pending ID)
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <Home className="h-5 w-5 text-stone-400" />
              <p className="mt-3 font-mono text-2xl font-bold text-stone-900">
                {data.metrics.activeListings} / {data.metrics.totalListings}
              </p>
              <p className="text-xs text-stone-500">Active / Total Listings</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <DollarSign className="h-5 w-5 text-stone-400" />
              <p className="mt-3 font-mono text-2xl font-bold text-stone-900 tabular-nums">
                {formatCurrency(data.metrics.grossVolume, 'PKR')}
              </p>
              <p className="text-xs text-stone-500">
                Escrow Volume ({data.metrics.pendingRefunds} pending refund)
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <Scale className="h-5 w-5 text-stone-400" />
              <p className="mt-3 font-mono text-2xl font-bold text-stone-900">
                {data.metrics.openDisputes}
              </p>
              <p className="text-xs text-stone-500">Open Disputes Requiring Review</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-stone-900">Operational Maintenance</h2>
                <span className="text-[11px] font-mono text-stone-500">
                  Mail: {data.metrics.emailProvider}
                </span>
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                Unpaid bookings automatically expire after the configured payment window to keep
                host calendars free. You can also trigger an immediate cleanup sweep below.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={busyId === 'expire-stale'}
                  onClick={handleExpireStale}
                  className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  {busyId === 'expire-stale' ? 'Sweeping...' : 'Run Unpaid Booking Expiry Sweep'}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('audit')}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                >
                  Inspect Audit Trail
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
              <h2 className="text-base font-bold text-stone-900">Recent Admin Activity</h2>
              {data.auditLogs.length === 0 ? (
                <p className="text-xs text-stone-500">No admin actions recorded yet.</p>
              ) : (
                <ul className="divide-y divide-stone-100 text-xs">
                  {data.auditLogs.slice(0, 4).map((log) => (
                    <li key={log.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900">
                          {log.action.replace(/_/g, ' ')}{' '}
                          <span className="font-normal text-stone-500">
                            · {log.targetLabel || log.targetId}
                          </span>
                        </p>
                        <p className="text-stone-600 truncate">{log.details}</p>
                      </div>
                      <span className="text-[11px] font-mono text-stone-400 shrink-0">
                        {new Date(log.createdAt).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* USERS & SUSPENSION */}
      {tab === 'users' && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6">
          <h2 className="text-base font-bold text-stone-900 mb-4">User Directory & Suspension</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
                <tr>
                  <th className="py-2.5 pe-4 text-start">Member</th>
                  <th className="py-2.5 pe-4 text-start">Role & Tier</th>
                  <th className="py-2.5 pe-4 text-start">Verification</th>
                  <th className="py-2.5 pe-4 text-start">Status</th>
                  <th className="py-2.5 text-end">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pe-4">
                      <p className="font-semibold text-stone-900">
                        {u.firstName} {u.lastName}
                      </p>
                      <p className="text-xs text-stone-500">{u.email}</p>
                    </td>
                    <td className="py-3 pe-4 text-xs uppercase text-stone-600">
                      {u.role} · {u.accountType}
                    </td>
                    <td className="py-3 pe-4 text-xs font-semibold">
                      <span
                        className={
                          u.verificationStatus === 'verified'
                            ? 'text-emerald-700'
                            : u.verificationStatus === 'rejected'
                            ? 'text-rose-600'
                            : 'text-amber-700'
                        }
                      >
                        {u.verificationStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 pe-4 text-xs font-semibold">
                      {u.suspended ? (
                        <span className="text-rose-600">Suspended</span>
                      ) : (
                        <span className="text-emerald-700">Active</span>
                      )}
                    </td>
                    <td className="py-3 text-end">
                      {u.id === currentAdmin?.id ? (
                        <span className="text-xs text-stone-400">Current Admin</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => handleToggleSuspend(u)}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                            u.suspended
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'border border-rose-200 text-rose-700 hover:bg-rose-50'
                          }`}
                        >
                          {u.suspended ? (
                            <>
                              <UserCheck className="h-3.5 w-3.5" />
                              Reactivate
                            </>
                          ) : (
                            <>
                              <Ban className="h-3.5 w-3.5" />
                              Suspend
                            </>
                          )}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VERIFICATION QUEUE */}
      {tab === 'verifications' && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-stone-900">Identity Verification Queue</h2>
          <div className="divide-y divide-stone-100">
            {verificationQueue.map((u) => {
              const completedCount = Object.values(u.verificationSteps).filter(Boolean).length;
              return (
                <div
                  key={u.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-stone-900">
                        {u.firstName} {u.lastName}
                      </p>
                      <span
                        className={`text-[11px] font-semibold uppercase ${
                          u.verificationStatus === 'verified'
                            ? 'text-emerald-700'
                            : u.verificationStatus === 'rejected'
                            ? 'text-rose-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {u.verificationStatus.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {u.email} · {u.phone} · {completedCount}/5 layers completed
                      {u.cnicNumber ? ` · CNIC: ${u.cnicNumber}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === u.id || u.verificationStatus === 'verified'}
                      onClick={() => handleVerificationDecision(u, 'approve')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === u.id || u.verificationStatus === 'rejected'}
                      onClick={() => handleVerificationDecision(u, 'reject')}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LISTINGS MODERATION */}
      {tab === 'listings' && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-stone-900">Marketplace Listing Moderation</h2>
          <div className="divide-y divide-stone-100">
            {data.listings.map((l) => (
              <div
                key={l.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={l.images[0]}
                    alt={l.title}
                    className="h-14 w-20 rounded-xl object-cover shrink-0 bg-stone-100"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-stone-900 truncate">{l.title}</p>
                    <p className="text-xs text-stone-500">
                      Host: {l.ownerName} · {l.location.city} ·{' '}
                      {formatCurrency(l.price, l.currency)}/{l.pricePeriod} · Status:{' '}
                      <strong className="uppercase text-stone-800">{l.status}</strong>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {l.status !== 'active' ? (
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      onClick={() => handleModerateListing(l, 'activate')}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Activate
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === l.id}
                      onClick={() => handleModerateListing(l, 'pause')}
                      className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                    >
                      Pause
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === l.id}
                    onClick={() => handleModerateListing(l, 'remove')}
                    aria-label={`Remove listing ${l.title}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BOOKINGS & PAYMENTS / REFUNDS */}
      {tab === 'payments' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="text-base font-bold text-stone-900 mb-4 flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#FF385C]" />
              Payments & Refund Ledger
            </h2>
            {data.payments.length === 0 ? (
              <p className="text-sm text-stone-500">No payments recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
                    <tr>
                      <th className="py-2.5 pe-4 text-start">Reference</th>
                      <th className="py-2.5 pe-4 text-start">Booking</th>
                      <th className="py-2.5 pe-4 text-start">Method</th>
                      <th className="py-2.5 pe-4 text-start">Amount</th>
                      <th className="py-2.5 pe-4 text-start">Status / Refund</th>
                      <th className="py-2.5 text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pe-4 font-mono text-xs font-semibold text-stone-900">
                          {p.transactionRef}
                          {p.refundRef && (
                            <span className="block text-[11px] text-emerald-700">
                              Refund: {p.refundRef}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pe-4 font-mono text-xs text-stone-600">#{p.bookingId}</td>
                        <td className="py-3 pe-4 text-xs uppercase text-stone-600">{p.method}</td>
                        <td className="py-3 pe-4 font-mono text-xs font-bold text-stone-900 tabular-nums">
                          {formatCurrency(p.amount, p.currency)}
                          {p.refundAmount ? (
                            <span className="block text-[11px] font-normal text-amber-700">
                              Refund: {formatCurrency(p.refundAmount, p.currency)}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-3 pe-4 text-xs font-semibold uppercase">
                          <span
                            className={
                              p.status === 'completed'
                                ? 'text-emerald-700'
                                : p.status === 'refund_pending'
                                ? 'text-amber-700'
                                : p.status === 'refunded' || p.status === 'partially_refunded'
                                ? 'text-blue-700'
                                : 'text-rose-600'
                            }
                          >
                            {p.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 text-end">
                          {['completed', 'refund_pending'].includes(p.status) &&
                          p.refundStatus !== 'processed' ? (
                            <button
                              type="button"
                              onClick={() => openRefundModal(p)}
                              className="rounded-lg bg-[#FF385C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#E31C5F]"
                            >
                              Issue Refund
                            </button>
                          ) : (
                            <span className="text-xs text-stone-400">
                              {p.refundStatus === 'processed' ? 'Refunded' : '—'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6">
            <h2 className="text-base font-bold text-stone-900 mb-4">All Platform Bookings</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
                  <tr>
                    <th className="py-2.5 pe-4 text-start">Booking</th>
                    <th className="py-2.5 pe-4 text-start">Renter / Host</th>
                    <th className="py-2.5 pe-4 text-start">Dates</th>
                    <th className="py-2.5 pe-4 text-start">Total</th>
                    <th className="py-2.5 text-start">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {data.bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3 pe-4">
                        <p className="font-semibold text-stone-900">{b.listingTitle}</p>
                        <p className="font-mono text-xs text-stone-500">#{b.id}</p>
                      </td>
                      <td className="py-3 pe-4 text-xs text-stone-600">
                        <p>Renter: {b.renterName}</p>
                        <p>Host: {b.ownerName}</p>
                      </td>
                      <td className="py-3 pe-4 text-xs text-stone-600">
                        {b.startDate} → {b.endDate}
                      </td>
                      <td className="py-3 pe-4 font-mono text-xs font-bold text-stone-900 tabular-nums">
                        {formatCurrency(b.totalAmount, b.currency)}
                      </td>
                      <td className="py-3 text-xs font-semibold uppercase text-stone-700">
                        {b.status} · {b.paymentStatus.replace(/_/g, ' ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* DISPUTES QUEUE */}
      {tab === 'disputes' && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-stone-900">Dispute Resolution Desk</h2>
          {data.disputes.length === 0 ? (
            <p className="text-sm text-stone-500">No disputes filed.</p>
          ) : (
            <div className="space-y-4">
              {data.disputes.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl border border-stone-200 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-stone-900">
                        #{d.id} — {d.subject}
                      </p>
                      <p className="text-xs text-stone-500">
                        Reported by {d.reporterName} · Reason: {d.reason.replace('_', ' ')}
                        {d.bookingId ? ` · Booking #${d.bookingId}` : ''}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold uppercase ${
                        d.status === 'resolved' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {d.status}
                    </span>
                  </div>
                  <p className="text-xs text-stone-700 leading-relaxed">{d.description}</p>

                  {/* Evidence Attachments Viewer for Admin Review */}
                  {(d.evidence ?? []).length > 0 ? (
                    <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-3 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                        <Paperclip className="h-3.5 w-3.5 text-[#FF385C]" aria-hidden="true" />
                        Submitted Photo Evidence ({d.evidence.length})
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
                        {d.evidence.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => setLightboxEvidence(ev)}
                            className="group overflow-hidden rounded-lg border border-stone-200 bg-white text-start hover:border-stone-400 transition-colors"
                          >
                            <div className="aspect-[4/3] w-full overflow-hidden bg-stone-100">
                              <img
                                src={ev.url}
                                alt={ev.caption || ev.originalName}
                                className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                              />
                            </div>
                            <div className="p-1.5">
                              <p className="truncate text-[10px] font-semibold text-stone-800">
                                {ev.caption || ev.originalName}
                              </p>
                              <p className="truncate text-[10px] text-stone-500">
                                {ev.uploadedByName}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-stone-400 italic">
                      No photo evidence attached to this dispute.
                    </p>
                  )}

                  {/* Case Updates Timeline */}
                  {d.updates.length > 0 && (
                    <div className="space-y-1.5 border-t border-stone-100 pt-2.5">
                      {d.updates.map((u, idx) => (
                        <div key={idx} className="rounded-lg bg-stone-50 px-3 py-2 text-[11px] text-stone-700">
                          <span className="font-semibold text-stone-900">{u.author}: </span>
                          {u.message}
                        </div>
                      ))}
                    </div>
                  )}

                  {d.status !== 'resolved' && d.status !== 'closed' && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <label htmlFor={`resolve-note-${d.id}`} className="sr-only">
                        Resolution note for dispute {d.id}
                      </label>
                      <input
                        id={`resolve-note-${d.id}`}
                        type="text"
                        value={resolutionNotes[d.id] || ''}
                        onChange={(e) =>
                          setResolutionNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                        }
                        placeholder="Enter resolution decision & refund notes..."
                        className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyId === d.id}
                        onClick={() => handleResolveDispute(d)}
                        className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Resolve & Log
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Evidence Lightbox Modal */}
          {lightboxEvidence && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Dispute evidence image preview"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
              onClick={() => setLightboxEvidence(null)}
            >
              <div
                className="relative max-w-3xl w-full rounded-2xl bg-white overflow-hidden shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-stone-900">
                      {lightboxEvidence.caption || lightboxEvidence.originalName}
                    </p>
                    <p className="text-xs text-stone-500">
                      Uploaded by {lightboxEvidence.uploadedByName} ·{' '}
                      {new Date(lightboxEvidence.uploadedAt).toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Close evidence preview"
                    onClick={() => setLightboxEvidence(null)}
                    className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="bg-stone-950 flex items-center justify-center max-h-[72vh] overflow-auto">
                  <img
                    src={lightboxEvidence.url}
                    alt={lightboxEvidence.caption || lightboxEvidence.originalName}
                    className="max-h-[72vh] w-auto object-contain"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* AUDIT TRAIL */}
      {tab === 'audit' && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-[#FF385C]" />
              Immutable Admin Audit Trail
            </h2>
            <span className="text-xs text-stone-500">{data.auditLogs.length} entries</span>
          </div>
          {data.auditLogs.length === 0 ? (
            <p className="text-sm text-stone-500">No audit entries recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-stone-200 uppercase text-stone-500">
                  <tr>
                    <th className="py-2.5 pe-4 text-start">Timestamp</th>
                    <th className="py-2.5 pe-4 text-start">Administrator</th>
                    <th className="py-2.5 pe-4 text-start">Action</th>
                    <th className="py-2.5 pe-4 text-start">Target</th>
                    <th className="py-2.5 text-start">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {data.auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-3 pe-4 font-mono text-stone-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 pe-4 text-stone-900 font-medium">
                        {log.actorName}
                        <span className="block text-[11px] font-normal text-stone-500">
                          {log.actorEmail}
                        </span>
                      </td>
                      <td className="py-3 pe-4 font-mono font-semibold text-stone-800">
                        {log.action}
                      </td>
                      <td className="py-3 pe-4 text-stone-700">
                        <span className="uppercase text-[10px] font-semibold text-stone-400 block">
                          {log.targetType} · {log.targetId}
                        </span>
                        {log.targetLabel || '—'}
                      </td>
                      <td className="py-3 text-stone-600 max-w-xs">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* REFUND MODAL */}
      {refundTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-refund-title"
        >
          <form
            onSubmit={handleProcessRefund}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-stone-200 space-y-4"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-[#FF385C]" />
              <h3 id="admin-refund-title" className="text-lg font-bold text-stone-900">
                Process Refund ({refundTarget.transactionRef})
              </h3>
            </div>
            <p className="text-xs text-stone-600">
              Original settled amount:{' '}
              <strong className="font-mono">
                {formatCurrency(refundTarget.amount, refundTarget.currency)}
              </strong>{' '}
              via {refundTarget.method.toUpperCase()}.
            </p>
            <div>
              <label htmlFor="refund-amt" className="block text-xs font-semibold text-stone-700 mb-1">
                Refund Amount ({refundTarget.currency})
              </label>
              <input
                id="refund-amt"
                type="number"
                min={1}
                max={refundTarget.amount}
                required
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="refund-ref" className="block text-xs font-semibold text-stone-700 mb-1">
                Gateway / Bank Refund Reference (optional)
              </label>
              <input
                id="refund-ref"
                type="text"
                value={refundRef}
                onChange={(e) => setRefundRef(e.target.value)}
                placeholder="Auto-generated if left blank (e.g. RF-90412388)"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="refund-reason" className="block text-xs font-semibold text-stone-700 mb-1">
                Audit Reason
              </label>
              <textarea
                id="refund-reason"
                rows={3}
                required
                minLength={4}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full rounded-xl border border-stone-300 p-3 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === refundTarget.id}
                className="rounded-lg bg-[#FF385C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E31C5F] disabled:opacity-50"
              >
                {busyId === refundTarget.id ? 'Processing...' : 'Confirm & Log Refund'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
