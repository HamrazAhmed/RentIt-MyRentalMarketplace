import type { AccountType, ActiveRole, UserRole } from './types';

export type Permission =
  | 'browseListings'
  | 'createBooking'
  | 'viewBookingHistory'
  | 'createListing'
  | 'manageListings'
  | 'respondToBookings'
  | 'sendMessage'
  | 'writeReview'
  | 'manageDisputes'
  | 'accessAdminDashboard'
  | 'switchRole';

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  guest: ['browseListings'],
  renter: ['browseListings', 'createBooking', 'viewBookingHistory', 'sendMessage', 'writeReview'],
  owner: [
    'browseListings',
    'createListing',
    'manageListings',
    'respondToBookings',
    'viewBookingHistory',
    'sendMessage',
  ],
  dual_role: [
    'browseListings',
    'createBooking',
    'viewBookingHistory',
    'createListing',
    'manageListings',
    'respondToBookings',
    'sendMessage',
    'writeReview',
    'switchRole',
  ],
  moderator: [
    'browseListings',
    'viewBookingHistory',
    'sendMessage',
    'manageDisputes',
    'accessAdminDashboard',
  ],
  admin: [
    'browseListings',
    'createBooking',
    'viewBookingHistory',
    'createListing',
    'manageListings',
    'respondToBookings',
    'sendMessage',
    'writeReview',
    'manageDisputes',
    'accessAdminDashboard',
    'switchRole',
  ],
};

export function hasPermission(role: UserRole | undefined, permission: Permission): boolean {
  const effectiveRole: UserRole = role ?? 'guest';
  return ROLE_PERMISSIONS[effectiveRole]?.includes(permission) ?? false;
}

export function canSwitchRole(role: UserRole | undefined): boolean {
  return role === 'dual_role' || role === 'admin';
}

export function getDefaultActiveRole(role: UserRole): ActiveRole {
  if (role === 'admin' || role === 'moderator') return 'admin';
  if (role === 'owner') return 'owner';
  return 'renter';
}

export function shouldShowAds(accountType: AccountType | undefined): boolean {
  return accountType !== 'paid';
}

export function getListingDurationDays(accountType: AccountType): number {
  return accountType === 'paid' ? 30 : 2; // 30 days for paid vs 48 hours for free
}
