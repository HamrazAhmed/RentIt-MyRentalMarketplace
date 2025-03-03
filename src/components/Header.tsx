import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarCheck,
  CheckCheck,
  ChevronDown,
  Globe2,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PlusCircle,
  Scale,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import type { NotificationDTO } from '../../shared/types';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { useToast } from '../context/ToastContext';

export function Header() {
  const { user, logout, switchRole } = useAuth();
  const { t, toggleLang } = useI18n();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    apiRequest<{ notifications: NotificationDTO[]; unreadCount: number }>('/api/v1/notifications')
      .then((res) => {
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
      })
      .catch(() => {
        // Silent background refresh
      });
  }, [user]);

  useEffect(() => {
    setMenuOpen(false);
    setNotifOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications, location.pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setNotifOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    showToast('Signed out of MyRental Marketplace.', 'info');
    navigate('/');
  };

  const handleRoleToggle = async () => {
    if (!user) return;
    const next = user.activeRole === 'owner' ? 'renter' : 'owner';
    try {
      await switchRole(next);
      showToast(
        next === 'owner' ? 'Switched to Host mode.' : 'Switched to Renter mode.',
        'success'
      );
    } catch {
      showToast('Could not switch role right now.', 'error');
    }
  };

  const handleMarkRead = async (notif: NotificationDTO) => {
    if (!notif.read) {
      try {
        const res = await apiRequest<{ unreadCount: number }>(
          `/api/v1/notifications/${notif.id}/read`,
          { method: 'PATCH' }
        );
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
        );
        setUnreadCount(res.unreadCount);
      } catch {
        // Ignore transient failure
      }
    }
    setNotifOpen(false);
    if (notif.link) {
      navigate(notif.link);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/v1/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      showToast('Could not mark notifications read.', 'error');
    }
  };

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/90 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand */}
        <Link
          to="/"
          className="flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF385C] rounded-xl"
          aria-label="MyRental Marketplace Home"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF385C] text-white shadow-sm">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 3L4 7V13C4 18.2 7.5 21.8 12 23C16.5 21.8 20 18.2 20 13V7L12 3Z"
                fill="currentColor"
                fillOpacity="0.95"
              />
              <path
                d="M9 12.5L11 14.5L15.5 10"
                stroke="#FF385C"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <div className="leading-tight">
            <span className="block font-bold text-[18px] tracking-tight text-stone-900">
              {t('brand')}
            </span>
            <span className="block text-[11px] font-medium uppercase tracking-widest text-stone-500">
              {t('tagline')}
            </span>
          </div>
        </Link>

        {/* Zone 2: Primary Navigation (Desktop) */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
          <Link
            to="/search"
            className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
              isActive('/search')
                ? 'bg-stone-100 text-stone-900'
                : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
            }`}
          >
            {t('navExplore')}
          </Link>
          <Link
            to="/category/property"
            className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
              location.pathname.startsWith('/category')
                ? 'bg-stone-100 text-stone-900'
                : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
            }`}
          >
            {t('navCategories')}
          </Link>
          <Link
            to="/create-listing"
            className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
              isActive('/create-listing')
                ? 'bg-stone-100 text-stone-900'
                : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
            }`}
          >
            {t('navHost')}
          </Link>
          <Link
            to="/safety-guidelines"
            className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
              isActive('/safety-guidelines')
                ? 'bg-stone-100 text-stone-900'
                : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
            }`}
          >
            Trust & Safety
          </Link>
        </nav>

        {/* Zone 3: Language, Notifications & Account Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            aria-label="Toggle language between English and Urdu"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 sm:px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors"
          >
            <Globe2 className="h-4 w-4 text-stone-500" aria-hidden="true" />
            <span>{t('switchLangLabel')}</span>
          </button>

          {user && (
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setMenuOpen(false);
                  if (!notifOpen) fetchNotifications();
                }}
                aria-expanded={notifOpen}
                aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 transition-colors"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -end-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF385C] px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Notifications feed"
                  className="absolute end-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-stone-200 bg-white shadow-xl z-50 overflow-hidden"
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-stone-100">
                    <p className="text-sm font-bold text-stone-900">Notifications</p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF385C] hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark all read
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-stone-500">
                      You are all caught up. Booking, payment, and message alerts appear here.
                    </p>
                  ) : (
                    <ul className="max-h-80 overflow-y-auto divide-y divide-stone-100">
                      {notifications.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => handleMarkRead(n)}
                            className={`w-full text-start px-4 py-3 hover:bg-stone-50 transition-colors ${
                              n.read ? 'bg-white' : 'bg-[#FFF1F3]/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-stone-900 truncate">{n.title}</p>
                              {!n.read && (
                                <span
                                  className="h-2 w-2 rounded-full bg-[#FF385C] shrink-0"
                                  aria-label="Unread"
                                />
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-stone-600 line-clamp-2">{n.message}</p>
                            <p className="mt-1 text-[10px] text-stone-400">
                              {new Date(n.createdAt).toLocaleString()}
                            </p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-expanded={menuOpen}
                aria-label="Account menu"
                className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white py-1.5 ps-2 pe-3 text-sm font-medium text-stone-800 hover:border-stone-300 transition-colors"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-900 text-xs font-bold text-white">
                  {user.firstName[0]}
                  {user.lastName[0]}
                </span>
                <span className="hidden sm:inline max-w-[110px] truncate">{user.firstName}</span>
                <ChevronDown className="h-4 w-4 text-stone-500" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div className="absolute end-0 mt-2 w-64 rounded-2xl border border-stone-200 bg-white py-2 shadow-xl z-50">
                  <div className="px-4 py-2.5 border-b border-stone-100">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-stone-900 truncate">
                        {user.firstName} {user.lastName}
                      </p>
                      {user.verificationStatus === 'verified' && (
                        <ShieldCheck
                          className="h-4 w-4 text-emerald-600 shrink-0"
                          aria-label="Verified account"
                        />
                      )}
                    </div>
                    <p className="text-xs text-stone-500 truncate">{user.email}</p>
                    <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-stone-600">
                      <span className="uppercase tracking-wider">
                        {user.activeRole} · {user.accountType}
                      </span>
                      {user.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={handleRoleToggle}
                          className="text-[#FF385C] hover:underline font-semibold"
                        >
                          Switch to {user.activeRole === 'owner' ? 'Renter' : 'Host'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="py-1.5">
                    <Link
                      to="/dashboard"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                    >
                      <LayoutDashboard className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      {user.role === 'admin' ? 'Admin Console' : t('navDashboard')}
                    </Link>
                    <Link
                      to="/my-bookings"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                    >
                      <CalendarCheck className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      {t('navMyBookings')}
                    </Link>
                    <Link
                      to="/my-listings"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                    >
                      <Home className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      {t('navMyListings')}
                    </Link>
                    <Link
                      to="/messages"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                    >
                      <MessageSquare className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      {t('navMessages')}
                    </Link>
                  </div>

                  <div className="border-t border-stone-100 py-1.5">
                    <Link
                      to="/profile"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                    >
                      <User className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      {t('navProfile')}
                    </Link>
                    <Link
                      to="/verification"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                    >
                      <ShieldCheck className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      {t('navVerification')}
                    </Link>
                    <Link
                      to="/subscription"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                    >
                      <Sparkles className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      {t('navSubscription')}
                    </Link>
                    <Link
                      to="/emergency-contacts"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                    >
                      <ShieldAlert className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      {t('navEmergency')}
                    </Link>
                    <Link
                      to="/disputes"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                    >
                      <Scale className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      {t('navDisputes')}
                    </Link>
                    <Link
                      to="/settings"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
                    >
                      <Settings className="h-4 w-4 text-stone-400" aria-hidden="true" />
                      {t('navSettings')}
                    </Link>
                  </div>

                  <div className="border-t border-stone-100 pt-1.5">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 px-4 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      {t('navLogout')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100 transition-colors"
              >
                {t('navLogin')}
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-[#FF385C] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#E31C5F] transition-colors"
              >
                {t('navSignup')}
              </Link>
            </div>
          )}

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label="Toggle mobile navigation"
            className="md:hidden inline-flex items-center justify-center rounded-lg border border-stone-200 p-2 text-stone-700 hover:bg-stone-50"
          >
            {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <nav
          id="mobile-nav-drawer"
          aria-label="Mobile navigation"
          className="md:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-1"
        >
          <Link
            to="/search"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            {t('navExplore')}
          </Link>
          <Link
            to="/category/property"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            {t('navCategories')}
          </Link>
          <Link
            to="/create-listing"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            <PlusCircle className="h-4 w-4 text-[#FF385C]" aria-hidden="true" />
            {t('navHost')}
          </Link>
          <Link
            to="/safety-guidelines"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            Trust & Safety
          </Link>
          <Link
            to="/contact"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            Contact Support
          </Link>
          {!user && (
            <div className="pt-3 mt-2 border-t border-stone-100 grid grid-cols-2 gap-2">
              <Link
                to="/login"
                className="rounded-lg border border-stone-300 py-2.5 text-center text-sm font-semibold text-stone-800"
              >
                {t('navLogin')}
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-[#FF385C] py-2.5 text-center text-sm font-semibold text-white"
              >
                {t('navSignup')}
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
