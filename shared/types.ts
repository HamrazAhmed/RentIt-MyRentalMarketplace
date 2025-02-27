export type UserRole = 'guest' | 'renter' | 'owner' | 'dual_role' | 'admin' | 'moderator';
export type ActiveRole = 'renter' | 'owner' | 'admin';
export type AccountType = 'free' | 'paid';
export type VerificationStatus = 'not_verified' | 'pending' | 'verified' | 'rejected';

export type CategorySlug =
  | 'property'
  | 'vehicles'
  | 'clothes'
  | 'equipment'
  | 'service_providers'
  | 'animals'
  | 'boat'
  | 'air_transport';

export type PricePeriod = 'hour' | 'day' | 'week' | 'month';
export type ListingStatus = 'draft' | 'active' | 'paused' | 'archived' | 'expired';
export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'active'
  | 'completed'
  | 'cancelled'
  | 'declined'
  | 'expired';
export type PaymentMethod = 'jazzcash' | 'easypaisa' | 'card' | 'bank_transfer';
export type PaymentStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'refund_pending'
  | 'partially_refunded'
  | 'refunded';

export interface UserDTO {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: UserRole;
  activeRole: ActiveRole;
  accountType: AccountType;
  verificationStatus: VerificationStatus;
  verificationSteps: {
    email: boolean;
    phone: boolean;
    idCard: boolean;
    biometric: boolean;
    face: boolean;
  };
  cnicNumber?: string;
  city?: string;
  bio?: string;
  avatar?: string;
  language: 'en' | 'ur';
  currency: 'PKR' | 'USD';
  notifications: {
    bookingUpdates: boolean;
    messages: boolean;
    promotions: boolean;
    securityAlerts: boolean;
  };
  subscription?: {
    plan: 'free' | 'monthly_pkr' | 'monthly_usd';
    status: 'active' | 'cancelled' | 'expired';
    expiresAt?: string;
  };
  suspended?: boolean;
  suspendedReason?: string;
  suspendedAt?: string;
  createdAt: string;
}

export interface ListingLocation {
  address: string;
  city: string;
  province: string;
  area?: string;
  lat: number;
  lng: number;
}

export interface ListingDTO {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerVerified: boolean;
  ownerAccountType: AccountType;
  ownerJoinedYear: number;
  title: string;
  description: string;
  category: CategorySlug;
  subcategory: string;
  price: number;
  pricePeriod: PricePeriod;
  currency: 'PKR' | 'USD';
  securityDeposit: number;
  location: ListingLocation;
  images: string[];
  features: string[];
  specifications: Record<string, string>;
  rules: string[];
  instantBooking: boolean;
  maxGuests?: number;
  status: ListingStatus;
  featured: boolean;
  rating: number;
  reviewCount: number;
  views: number;
  expiresAt?: string;
  createdAt: string;
}

export interface BookingDTO {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImage: string;
  listingCity: string;
  listingCategory: CategorySlug;
  renterId: string;
  renterName: string;
  renterEmail: string;
  ownerId: string;
  ownerName: string;
  startDate: string;
  endDate: string;
  durationUnits: number;
  pricePeriod: PricePeriod;
  guests: number;
  unitPrice: number;
  subtotal: number;
  serviceFee: number;
  securityDeposit: number;
  totalAmount: number;
  currency: 'PKR' | 'USD';
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethod;
  specialRequests?: string;
  hasReview?: boolean;
  expiresAt?: string;
  cancelledAt?: string;
  cancelledBy?: 'renter' | 'owner' | 'admin' | 'system';
  cancellationReason?: string;
  refundEligibleAmount?: number;
  refundPolicyTier?: string;
  createdAt: string;
}

export interface PaymentDTO {
  id: string;
  bookingId: string;
  userId: string;
  amount: number;
  currency: 'PKR' | 'USD';
  method: PaymentMethod;
  status: PaymentStatus;
  transactionRef: string;
  gatewayMessage: string;
  refundAmount?: number;
  refundStatus?: 'none' | 'requested' | 'processed';
  refundReason?: string;
  refundedAt?: string;
  refundedBy?: string;
  refundRef?: string;
  createdAt: string;
}

export interface ReviewDTO {
  id: string;
  listingId: string;
  bookingId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerVerified: boolean;
  rating: number;
  comment: string;
  categoryRatings?: Record<string, number>;
  ownerResponse?: {
    text: string;
    respondedAt: string;
  };
  createdAt: string;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  read: boolean;
  createdAt: string;
}

export interface ConversationDTO {
  id: string;
  listingId?: string;
  listingTitle?: string;
  listingImage?: string;
  bookingId?: string;
  participants: Array<{
    id: string;
    name: string;
    verified: boolean;
    role: UserRole;
  }>;
  lastMessage?: string;
  lastMessageAt: string;
  unreadCount: number;
}

export interface EmergencyContactDTO {
  id: string;
  userId: string;
  name: string;
  relationship: string;
  phone: string;
  email?: string;
  city?: string;
  isPrimary: boolean;
  notes?: string;
  createdAt: string;
}

export interface DisputeEvidenceDTO {
  id: string;
  filename: string;
  originalName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  url: string;
  caption?: string;
  uploadedById: string;
  uploadedByName: string;
  uploadedAt: string;
}

export interface DisputeDTO {
  id: string;
  bookingId?: string;
  listingId?: string;
  listingTitle?: string;
  reporterId: string;
  reporterName: string;
  reason: 'damage' | 'no_show' | 'misrepresentation' | 'payment_issue' | 'safety' | 'other';
  subject: string;
  description: string;
  requestedResolution: string;
  status: 'open' | 'under_review' | 'resolved' | 'closed';
  evidence: DisputeEvidenceDTO[];
  updates: Array<{
    author: string;
    message: string;
    createdAt: string;
    evidenceIds?: string[];
  }>;
  createdAt: string;
}

export interface AdDTO {
  id: string;
  title: string;
  tagline: string;
  ctaLabel: string;
  ctaUrl: string;
  sponsor: string;
}

export type NotificationCategory =
  | 'booking'
  | 'payment'
  | 'message'
  | 'dispute'
  | 'verification'
  | 'account';

export interface NotificationDTO {
  id: string;
  userId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  emailSent?: boolean;
  createdAt: string;
}

export interface AdminAuditLogDTO {
  id: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  action: string;
  targetType: 'user' | 'listing' | 'booking' | 'payment' | 'dispute' | 'verification';
  targetId: string;
  targetLabel?: string;
  details: string;
  requestId?: string;
  createdAt: string;
}

