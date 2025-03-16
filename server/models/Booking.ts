import mongoose, { Schema, type Model } from 'mongoose';

const BookingSchema = new Schema(
  {
    listingId: { type: String, required: [true, 'Listing ID is required.'], index: true },
    listingTitle: { type: String, required: true, trim: true },
    listingImage: { type: String, default: '' },
    listingCity: { type: String, default: '' },
    listingCategory: {
      type: String,
      enum: [
        'property',
        'vehicles',
        'clothes',
        'equipment',
        'service_providers',
        'animals',
        'boat',
        'air_transport',
      ],
      required: true,
    },
    renterId: { type: String, required: [true, 'Renter ID is required.'], index: true },
    renterName: { type: String, required: true, trim: true },
    renterEmail: { type: String, required: true, trim: true, lowercase: true },
    ownerId: { type: String, required: [true, 'Owner ID is required.'], index: true },
    ownerName: { type: String, required: true, trim: true },
    startDate: {
      type: String,
      required: [true, 'Start date is required.'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Start date must use YYYY-MM-DD format.'],
    },
    endDate: {
      type: String,
      required: [true, 'End date is required.'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'End date must use YYYY-MM-DD format.'],
      validate: {
        validator: function (this: { startDate?: string }, value: string) {
          if (!this.startDate) return true;
          return new Date(value).getTime() > new Date(this.startDate).getTime();
        },
        message: 'End date must be after start date.',
      },
    },
    durationUnits: { type: Number, required: true, min: 1 },
    pricePeriod: { type: String, enum: ['hour', 'day', 'week', 'month'], default: 'day' },
    guests: { type: Number, required: true, min: 1, max: 500, default: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    subtotal: { type: Number, required: true, min: 0 },
    serviceFee: { type: Number, required: true, min: 0 },
    securityDeposit: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ['PKR', 'USD'], default: 'PKR' },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'active', 'completed', 'cancelled', 'declined', 'expired'],
      default: 'pending',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed', 'refund_pending', 'partially_refunded', 'refunded'],
      default: 'pending',
    },
    paymentMethod: {
      type: String,
      enum: ['jazzcash', 'easypaisa', 'card', 'bank_transfer'],
    },
    specialRequests: { type: String, trim: true, maxlength: 600, default: '' },
    hasReview: { type: Boolean, default: false },
    idempotencyKey: { type: String, trim: true },
    expiresAt: { type: String, index: true },
    cancelledAt: { type: String },
    cancelledBy: { type: String, enum: ['renter', 'owner', 'admin', 'system'] },
    cancellationReason: { type: String, trim: true, maxlength: 400 },
    refundEligibleAmount: { type: Number, min: 0 },
    refundPolicyTier: { type: String, trim: true, maxlength: 60 },
  },
  { timestamps: true }
);

// Indexes for double-booking conflict queries, availability search, expiry sweeps, dashboards, and per-user idempotency
BookingSchema.index({ listingId: 1, status: 1, startDate: 1, endDate: 1 });
BookingSchema.index({ status: 1, startDate: 1, endDate: 1, listingId: 1 });
BookingSchema.index({ status: 1, paymentStatus: 1, expiresAt: 1 });
BookingSchema.index({ renterId: 1, createdAt: -1 });
BookingSchema.index({ ownerId: 1, createdAt: -1 });
BookingSchema.index({ renterId: 1, idempotencyKey: 1 }, { unique: true, sparse: true });

export const BookingModel: Model<unknown> =
  mongoose.models.Booking || mongoose.model('Booking', BookingSchema);
