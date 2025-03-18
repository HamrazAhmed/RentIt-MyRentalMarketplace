import mongoose, { Schema, type Model } from 'mongoose';

const CategorySchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    subcategories: { type: [String], default: [] },
  },
  { timestamps: true }
);

const VerificationSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    step: { type: String, enum: ['email', 'phone', 'idCard', 'biometric', 'face'], required: true },
    cnicNumber: { type: String, trim: true },
    status: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'verified' },
  },
  { timestamps: true }
);

const DisputeSchema = new Schema(
  {
    bookingId: { type: String, index: true },
    listingId: { type: String, index: true },
    listingTitle: { type: String, trim: true },
    reporterId: { type: String, required: [true, 'Reporter ID is required.'], index: true },
    reporterName: { type: String, required: true, trim: true },
    reason: {
      type: String,
      enum: ['damage', 'no_show', 'misrepresentation', 'payment_issue', 'safety', 'other'],
      required: true,
    },
    subject: {
      type: String,
      required: [true, 'Dispute subject is required.'],
      trim: true,
      minlength: 4,
      maxlength: 120,
    },
    description: {
      type: String,
      required: [true, 'Dispute description is required.'],
      trim: true,
      minlength: 15,
      maxlength: 2000,
    },
    requestedResolution: { type: String, trim: true, maxlength: 200, default: 'Mediation & review' },
    status: {
      type: String,
      enum: ['open', 'under_review', 'resolved', 'closed'],
      default: 'open',
      index: true,
    },
    evidence: {
      type: [
        {
          id: { type: String, required: true },
          filename: { type: String, required: true, trim: true },
          originalName: { type: String, required: true, trim: true, maxlength: 120 },
          mimeType: {
            type: String,
            enum: ['image/jpeg', 'image/png', 'image/webp'],
            required: true,
          },
          sizeBytes: { type: Number, required: true, min: 1, max: 5 * 1024 * 1024 },
          url: { type: String, required: true, trim: true },
          caption: { type: String, trim: true, maxlength: 200 },
          uploadedById: { type: String, required: true },
          uploadedByName: { type: String, required: true, trim: true },
          uploadedAt: { type: String, required: true },
        },
      ],
      default: [],
      validate: {
        validator: (arr: unknown[]) => arr.length <= 10,
        message: 'Maximum 10 evidence images allowed per dispute.',
      },
    },
    updates: [
      {
        author: { type: String, required: true },
        message: { type: String, required: true },
        createdAt: { type: String, required: true },
        evidenceIds: { type: [String], default: undefined },
      },
    ],
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

DisputeSchema.index({ reporterId: 1, deletedAt: 1, createdAt: -1 });
DisputeSchema.index({ status: 1, deletedAt: 1 });

const SubscriptionSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    plan: { type: String, enum: ['free', 'monthly_pkr', 'monthly_usd'], default: 'free' },
    status: { type: String, enum: ['active', 'cancelled', 'expired'], default: 'active' },
    expiresAt: { type: String },
  },
  { timestamps: true }
);

const EmergencyContactSchema = new Schema(
  {
    userId: { type: String, required: [true, 'User ID is required.'], index: true },
    name: { type: String, required: [true, 'Contact name is required.'], trim: true, maxlength: 80 },
    relationship: { type: String, required: [true, 'Relationship is required.'], trim: true, maxlength: 50 },
    phone: { type: String, required: [true, 'Phone number is required.'], trim: true, maxlength: 30 },
    email: { type: String, trim: true, maxlength: 120 },
    city: { type: String, trim: true, maxlength: 60 },
    isPrimary: { type: Boolean, default: false },
    notes: { type: String, trim: true, maxlength: 250 },
  },
  { timestamps: true }
);

EmergencyContactSchema.index({ userId: 1, isPrimary: -1 });

const AdSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    tagline: { type: String, required: true, trim: true },
    ctaLabel: { type: String, required: true, trim: true },
    ctaUrl: { type: String, required: true, trim: true },
    sponsor: { type: String, required: true, trim: true },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

const AdDisplayLogSchema = new Schema(
  {
    adId: { type: String, required: true, index: true },
    userId: { type: String },
    placement: { type: String, default: 'marketplace' },
  },
  { timestamps: true }
);

VerificationSchema.index({ userId: 1, step: 1 }, { unique: true });

const NotificationSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    category: {
      type: String,
      enum: ['booking', 'payment', 'message', 'dispute', 'verification', 'account'],
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 600 },
    link: { type: String, trim: true, maxlength: 200 },
    read: { type: Boolean, default: false, index: true },
    emailSent: { type: Boolean, default: false },
  },
  { timestamps: true }
);

NotificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

const AdminAuditLogSchema = new Schema(
  {
    actorId: { type: String, required: true, index: true },
    actorName: { type: String, required: true, trim: true },
    actorEmail: { type: String, required: true, trim: true, lowercase: true },
    action: { type: String, required: true, trim: true, index: true },
    targetType: {
      type: String,
      enum: ['user', 'listing', 'booking', 'payment', 'dispute', 'verification'],
      required: true,
      index: true,
    },
    targetId: { type: String, required: true, index: true },
    targetLabel: { type: String, trim: true, maxlength: 160 },
    details: { type: String, required: true, trim: true, maxlength: 800 },
    requestId: { type: String, trim: true },
  },
  { timestamps: true }
);

AdminAuditLogSchema.index({ createdAt: -1 });
AdminAuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });

export const CategoryModel: Model<unknown> =
  mongoose.models.Category || mongoose.model('Category', CategorySchema);
export const VerificationModel: Model<unknown> =
  mongoose.models.Verification || mongoose.model('Verification', VerificationSchema);
export const DisputeModel: Model<unknown> =
  mongoose.models.Dispute || mongoose.model('Dispute', DisputeSchema);
export const SubscriptionModel: Model<unknown> =
  mongoose.models.Subscription || mongoose.model('Subscription', SubscriptionSchema);
export const EmergencyContactModel: Model<unknown> =
  mongoose.models.EmergencyContact || mongoose.model('EmergencyContact', EmergencyContactSchema);
export const AdModel: Model<unknown> =
  mongoose.models.Ad || mongoose.model('Ad', AdSchema);
export const AdDisplayLogModel: Model<unknown> =
  mongoose.models.AdDisplayLog || mongoose.model('AdDisplayLog', AdDisplayLogSchema);
export const NotificationModel: Model<unknown> =
  mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
export const AdminAuditLogModel: Model<unknown> =
  mongoose.models.AdminAuditLog || mongoose.model('AdminAuditLog', AdminAuditLogSchema);
