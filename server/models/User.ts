import mongoose, { Schema, type Model } from 'mongoose';

const RefreshTokenSchema = new Schema(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { _id: false }
);

const UserSchema = new Schema(
  {
    firstName: {
      type: String,
      required: [true, 'First name is required.'],
      trim: true,
      minlength: [1, 'First name cannot be empty.'],
      maxlength: [60, 'First name cannot exceed 60 characters.'],
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required.'],
      trim: true,
      minlength: [1, 'Last name cannot be empty.'],
      maxlength: [60, 'Last name cannot exceed 60 characters.'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Provide a valid email address.'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required.'],
      trim: true,
      minlength: [7, 'Phone number is too short.'],
      maxlength: [30, 'Phone number is too long.'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required.'],
    },
    role: {
      type: String,
      enum: ['renter', 'owner', 'dual_role', 'admin', 'moderator'],
      default: 'dual_role',
      index: true,
    },
    activeRole: {
      type: String,
      enum: ['renter', 'owner', 'admin'],
      default: 'renter',
    },
    accountType: {
      type: String,
      enum: ['free', 'paid'],
      default: 'free',
    },
    verificationStatus: {
      type: String,
      enum: ['not_verified', 'pending', 'verified', 'rejected'],
      default: 'not_verified',
      index: true,
    },
    verificationSteps: {
      email: { type: Boolean, default: true },
      phone: { type: Boolean, default: false },
      idCard: { type: Boolean, default: false },
      biometric: { type: Boolean, default: false },
      face: { type: Boolean, default: false },
    },
    cnicNumber: {
      type: String,
      trim: true,
      match: [/^\d{5}-\d{7}-\d$/, 'CNIC must use 13-digit format (e.g. 35202-1234567-1).'],
    },
    city: { type: String, trim: true, maxlength: 60, default: 'Lahore' },
    bio: { type: String, trim: true, maxlength: 500, default: '' },
    language: { type: String, enum: ['en', 'ur'], default: 'en' },
    currency: { type: String, enum: ['PKR', 'USD'], default: 'PKR' },
    notifications: {
      bookingUpdates: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      promotions: { type: Boolean, default: false },
      securityAlerts: { type: Boolean, default: true },
    },
    subscription: {
      plan: { type: String, enum: ['free', 'monthly_pkr', 'monthly_usd'], default: 'free' },
      status: { type: String, enum: ['active', 'cancelled', 'expired'], default: 'active' },
      expiresAt: { type: String },
    },
    refreshTokenHashes: {
      type: [RefreshTokenSchema],
      default: [],
    },
    suspended: { type: Boolean, default: false, index: true },
    suspendedReason: { type: String, trim: true, maxlength: 300 },
    suspendedAt: { type: String },
  },
  { timestamps: true }
);

// email already has unique: true on field; enforce unique CNIC when provided
UserSchema.index({ cnicNumber: 1 }, { unique: true, sparse: true });
UserSchema.index({ role: 1, verificationStatus: 1 });
UserSchema.index({ suspended: 1, createdAt: -1 });

export const UserModel: Model<unknown> =
  mongoose.models.User || mongoose.model('User', UserSchema);
