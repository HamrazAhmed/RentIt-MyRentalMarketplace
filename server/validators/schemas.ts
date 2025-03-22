import { z } from 'zod';
import { validateCategorySubcategory } from '../../shared/categories';
import { validateLuhnCardNumber, validatePakistanMobile } from '../../shared/pricing';

const categoryEnum = z.enum([
  'property',
  'vehicles',
  'clothes',
  'equipment',
  'service_providers',
  'animals',
  'boat',
  'air_transport',
]);

const pricePeriodEnum = z.enum(['hour', 'day', 'week', 'month']);
const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.');

// --- AUTH ---
export const registerSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required.').max(60),
  lastName: z.string().trim().min(1, 'Last name is required.').max(60),
  email: z.string().trim().email('Provide a valid email address.').max(120).toLowerCase(),
  phone: z.string().trim().min(7, 'Provide a valid phone number.').max(30),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password is too long.'),
  role: z.enum(['renter', 'owner', 'dual_role']).default('dual_role'),
  accountType: z.enum(['free', 'paid']).default('free'),
  city: z.string().trim().max(60).default('Lahore'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Provide a valid email address.').max(120).toLowerCase(),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const switchRoleSchema = z.object({
  activeRole: z.enum(['renter', 'owner', 'admin']),
});

export const verifyStepSchema = z.object({
  step: z.enum(['email', 'phone', 'idCard', 'biometric', 'face']),
  cnicNumber: z
    .string()
    .trim()
    .regex(/^\d{5}-\d{7}-\d$/, 'CNIC must match 13-digit format (e.g., 35202-1234567-1).')
    .optional(),
});

// --- PROFILE ---
export const updateProfileSchema = z.object({
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  phone: z.string().trim().min(7).max(30).optional(),
  city: z.string().trim().max(60).optional(),
  bio: z.string().trim().max(500).optional(),
  language: z.enum(['en', 'ur']).optional(),
  currency: z.enum(['PKR', 'USD']).optional(),
  notifications: z
    .object({
      bookingUpdates: z.boolean(),
      messages: z.boolean(),
      promotions: z.boolean(),
      securityAlerts: z.boolean(),
    })
    .optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(128),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
});

// --- LISTINGS ---
export const listListingsQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    category: categoryEnum.optional(),
    subcategory: z.string().trim().max(80).optional(),
    city: z.string().trim().max(60).optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    startDate: isoDateString.optional(),
    endDate: isoDateString.optional(),
    instantBooking: z
      .union([z.literal('true'), z.literal('false'), z.boolean()])
      .transform((v) => v === true || v === 'true')
      .optional(),
    featured: z
      .union([z.literal('true'), z.literal('false'), z.boolean()])
      .transform((v) => v === true || v === 'true')
      .optional(),
    sort: z.enum(['newest', 'price_asc', 'price_desc', 'rating']).default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine(
    (d) =>
      !d.startDate ||
      !d.endDate ||
      new Date(d.endDate).getTime() > new Date(d.startDate).getTime(),
    {
      message: 'endDate must be after startDate when filtering by availability.',
      path: ['endDate'],
    }
  );

export const createListingSchema = z
  .object({
    title: z.string().trim().min(6, 'Title must be at least 6 characters.').max(120),
    description: z.string().trim().min(20, 'Description must be at least 20 characters.').max(2500),
    category: categoryEnum,
    subcategory: z.string().trim().min(1, 'Subcategory is required.').max(80),
    price: z.coerce.number().positive('Price must be greater than 0.').max(100_000_000),
    pricePeriod: pricePeriodEnum.default('day'),
    securityDeposit: z.coerce.number().min(0).max(50_000_000).default(0),
    city: z.string().trim().min(2, 'City is required.').max(60),
    area: z.string().trim().max(80).optional().default(''),
    address: z.string().trim().min(4, 'Address is required.').max(200),
    maxGuests: z.coerce.number().int().min(1).max(500).default(2),
    instantBooking: z.boolean().default(false),
    images: z.array(z.string().trim().max(300)).max(6).optional().default([]),
    features: z.array(z.string().trim().max(80)).max(20).optional().default([]),
    rules: z.array(z.string().trim().max(140)).max(15).optional().default([]),
    specifications: z.record(z.string().max(60), z.string().max(120)).optional(),
  })
  .superRefine((val, ctx) => {
    const check = validateCategorySubcategory(val.category, val.subcategory);
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['subcategory'],
        message: check.error || 'Invalid subcategory.',
      });
    }
  });

export const updateListingSchema = z.object({
  title: z.string().trim().min(6).max(120).optional(),
  description: z.string().trim().min(20).max(2500).optional(),
  category: categoryEnum.optional(),
  subcategory: z.string().trim().min(1).max(80).optional(),
  price: z.coerce.number().positive().max(100_000_000).optional(),
  pricePeriod: pricePeriodEnum.optional(),
  securityDeposit: z.coerce.number().min(0).max(50_000_000).optional(),
  instantBooking: z.boolean().optional(),
});

export const patchListingStatusSchema = z.object({
  status: z.enum(['active', 'paused', 'draft']),
});

// --- BOOKINGS ---
export const createBookingSchema = z
  .object({
    listingId: z.string().trim().min(1, 'Listing ID is required.').max(64),
    startDate: isoDateString,
    endDate: isoDateString,
    guests: z.coerce.number().int().min(1).max(500).default(1),
    specialRequests: z.string().trim().max(600).optional().default(''),
    idempotencyKey: z.string().trim().min(4).max(120).optional(),
  })
  .refine((data) => new Date(data.endDate).getTime() > new Date(data.startDate).getTime(), {
    message: 'End date must be after start date.',
    path: ['endDate'],
  });

export const updateBookingStatusSchema = z.object({
  action: z.enum(['cancel', 'accept', 'decline', 'complete']),
  reason: z.string().trim().max(400).optional(),
});

// --- PAYMENTS & WEBHOOKS ---
export const processPaymentSchema = z
  .object({
    bookingId: z.string().trim().min(1, 'Booking ID is required.').max(64),
    method: z.enum(['jazzcash', 'easypaisa', 'card', 'bank_transfer']),
    mobileNumber: z.string().trim().max(25).optional(),
    mpin: z.string().trim().max(10).optional(),
    cardHolder: z.string().trim().max(80).optional(),
    cardNumber: z.string().trim().max(30).optional(),
    cardExpiry: z.string().trim().max(10).optional(),
    cardCvc: z.string().trim().max(6).optional(),
    bankReference: z.string().trim().max(60).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.method === 'jazzcash' || val.method === 'easypaisa') {
      if (!val.mobileNumber || !validatePakistanMobile(val.mobileNumber)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['mobileNumber'],
          message: 'Enter a valid Pakistani mobile number (e.g., 03001234567).',
        });
      }
      if (!val.mpin || !/^\d{4,6}$/.test(val.mpin)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['mpin'],
          message: 'Enter a valid 4 to 6 digit wallet MPIN.',
        });
      }
    } else if (val.method === 'card') {
      if (!val.cardHolder) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['cardHolder'], message: 'Cardholder name is required.' });
      }
      if (!val.cardNumber || !validateLuhnCardNumber(val.cardNumber)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['cardNumber'], message: 'Invalid credit or debit card number.' });
      }
      if (!val.cardExpiry || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(val.cardExpiry)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['cardExpiry'], message: 'Expiry must use MM/YY format.' });
      }
      if (!val.cardCvc || !/^\d{3,4}$/.test(val.cardCvc)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['cardCvc'], message: 'Invalid 3 or 4 digit CVC.' });
      }
    } else if (val.method === 'bank_transfer') {
      if (!val.bankReference || val.bankReference.length < 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bankReference'],
          message: 'Enter a valid bank IBFT reference number.',
        });
      }
    }
  });

export const paymentWebhookSchema = z.object({
  eventId: z.string().trim().min(4).max(120),
  transactionRef: z.string().trim().min(4).max(120),
  bookingId: z.string().trim().min(1).max(64),
  status: z.enum(['completed', 'failed', 'refunded']),
  amount: z.coerce.number().positive(),
  gatewayMessage: z.string().trim().max(240).optional(),
});

// --- REVIEWS, CONVERSATIONS, SUBSCRIPTIONS, EMERGENCY, DISPUTES ---
export const createReviewSchema = z.object({
  bookingId: z.string().trim().min(1).max(64),
  rating: z.coerce.number().min(1).max(5),
  comment: z.string().trim().min(10, 'Review must be at least 10 characters.').max(1200),
});

export const respondReviewSchema = z.object({
  text: z.string().trim().min(3, 'Response must be at least 3 characters.').max(800),
});

export const createConversationSchema = z
  .object({
    listingId: z.string().trim().max(64).optional(),
    recipientId: z.string().trim().max(64).optional(),
  })
  .refine((d) => Boolean(d.listingId || d.recipientId), {
    message: 'Provide either listingId or recipientId.',
  });

export const sendMessageSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty.').max(1200),
});

export const upgradeSubscriptionSchema = z.object({
  plan: z.enum(['monthly_pkr', 'monthly_usd']),
});

export const createEmergencyContactSchema = z.object({
  name: z.string().trim().min(2).max(80),
  relationship: z.string().trim().min(2).max(50),
  phone: z.string().trim().min(9, 'Provide a valid phone number.').max(30),
  email: z.string().trim().email().max(120).optional().or(z.literal('')),
  city: z.string().trim().max(60).optional().default(''),
  notes: z.string().trim().max(250).optional().default(''),
  isPrimary: z.boolean().optional().default(false),
});

export const createDisputeSchema = z.object({
  bookingId: z.string().trim().max(64).optional(),
  listingId: z.string().trim().max(64).optional(),
  reason: z.enum(['damage', 'no_show', 'misrepresentation', 'payment_issue', 'safety', 'other']),
  subject: z.string().trim().min(4, 'Subject must be at least 4 characters.').max(120),
  description: z.string().trim().min(15, 'Description must be at least 15 characters.').max(2000),
  requestedResolution: z.string().trim().max(200).optional().default('Mediation & review'),
  evidenceCaption: z.string().trim().max(200).optional().default(''),
});

export const respondDisputeSchema = z.object({
  message: z.string().trim().max(1200).optional().default(''),
  caption: z.string().trim().max(200).optional().default(''),
});

export const resolveDisputeSchema = z.object({
  note: z.string().trim().min(4).max(400).default('Resolved by MyRental Trust & Safety.'),
});

// --- ADMIN OPERATIONS ---
export const adminSuspendUserSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().trim().max(300).optional().default(''),
});

export const adminVerifyUserSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(300).optional().default(''),
});

export const adminModerateListingSchema = z.object({
  action: z.enum(['activate', 'pause', 'remove']),
  reason: z.string().trim().max(300).optional().default(''),
});

export const adminRefundPaymentSchema = z.object({
  amount: z.coerce.number().positive('Refund amount must be positive.').optional(),
  reason: z.string().trim().min(4, 'Provide a refund reason for the audit trail.').max(400),
  refundRef: z.string().trim().max(80).optional(),
});

// --- SUPPORT CONTACT ---
export const supportContactSchema = z.object({
  name: z.string().trim().min(2, 'Your name is required.').max(80),
  email: z.string().trim().email('Provide a valid email address.').max(120),
  topic: z.enum(['booking', 'payment_refund', 'verification', 'safety', 'hosting', 'other']),
  bookingId: z.string().trim().max(64).optional().default(''),
  message: z.string().trim().min(15, 'Please include at least 15 characters of detail.').max(2000),
});
