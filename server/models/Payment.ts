import mongoose, { Schema, type Model } from 'mongoose';

const PaymentSchema = new Schema(
  {
    bookingId: { type: String, required: [true, 'Booking ID is required.'], index: true },
    userId: { type: String, required: [true, 'User ID is required.'], index: true },
    amount: { type: Number, required: [true, 'Amount is required.'], min: [1, 'Amount must be positive.'] },
    currency: { type: String, enum: ['PKR', 'USD'], default: 'PKR' },
    method: {
      type: String,
      enum: ['jazzcash', 'easypaisa', 'card', 'bank_transfer'],
      required: [true, 'Payment method is required.'],
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed', 'refund_pending', 'partially_refunded', 'refunded'],
      default: 'pending',
      index: true,
    },
    transactionRef: {
      type: String,
      required: [true, 'Transaction reference is required.'],
      unique: true,
      trim: true,
    },
    gatewayMessage: { type: String, required: true, trim: true, maxlength: 300 },
    gatewayVerified: { type: Boolean, default: false },
    webhookEvents: { type: [String], default: [] },
    refundAmount: { type: Number, min: 0 },
    refundStatus: { type: String, enum: ['none', 'requested', 'processed'], default: 'none' },
    refundReason: { type: String, trim: true, maxlength: 400 },
    refundedAt: { type: String },
    refundedBy: { type: String, trim: true },
    refundRef: { type: String, trim: true },
  },
  { timestamps: true }
);

PaymentSchema.index({ bookingId: 1, createdAt: -1 });
PaymentSchema.index({ refundRef: 1 }, { unique: true, sparse: true });
PaymentSchema.index({ status: 1, refundStatus: 1 });

export const PaymentModel: Model<unknown> =
  mongoose.models.Payment || mongoose.model('Payment', PaymentSchema);
