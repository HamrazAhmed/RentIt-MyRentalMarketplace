import mongoose, { Schema, type Model } from 'mongoose';

const ReviewSchema = new Schema(
  {
    listingId: { type: String, required: [true, 'Listing ID is required.'], index: true },
    bookingId: { type: String, required: [true, 'Booking ID is required.'], unique: true },
    reviewerId: { type: String, required: [true, 'Reviewer ID is required.'], index: true },
    reviewerName: { type: String, required: true, trim: true },
    reviewerVerified: { type: Boolean, default: false },
    rating: {
      type: Number,
      required: [true, 'Rating is required.'],
      min: [1, 'Rating must be at least 1.'],
      max: [5, 'Rating cannot exceed 5.'],
    },
    comment: {
      type: String,
      required: [true, 'Review comment is required.'],
      trim: true,
      minlength: [10, 'Comment must be at least 10 characters.'],
      maxlength: [1200, 'Comment cannot exceed 1200 characters.'],
    },
    categoryRatings: { type: Schema.Types.Mixed },
    ownerResponse: {
      text: { type: String, trim: true, maxlength: 800 },
      respondedAt: { type: String },
    },
  },
  { timestamps: true }
);

// bookingId already has unique: true at the field level
ReviewSchema.index({ listingId: 1, createdAt: -1 });

export const ReviewModel: Model<unknown> =
  mongoose.models.Review || mongoose.model('Review', ReviewSchema);
