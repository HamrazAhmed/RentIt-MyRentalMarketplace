import mongoose, { Schema, type Model } from 'mongoose';
import { validateCategorySubcategory } from '../../shared/categories';
import type { CategorySlug } from '../../shared/types';

const VALID_CATEGORIES: CategorySlug[] = [
  'property',
  'vehicles',
  'clothes',
  'equipment',
  'service_providers',
  'animals',
  'boat',
  'air_transport',
];

const ListingSchema = new Schema(
  {
    ownerId: { type: String, required: [true, 'Owner ID is required.'], index: true },
    ownerName: { type: String, required: true, trim: true, maxlength: 120 },
    ownerVerified: { type: Boolean, default: false },
    ownerAccountType: { type: String, enum: ['free', 'paid'], default: 'free' },
    ownerJoinedYear: { type: Number, default: () => new Date().getFullYear() },
    title: {
      type: String,
      required: [true, 'Listing title is required.'],
      trim: true,
      minlength: [6, 'Title must be at least 6 characters.'],
      maxlength: [120, 'Title cannot exceed 120 characters.'],
    },
    description: {
      type: String,
      required: [true, 'Listing description is required.'],
      trim: true,
      minlength: [20, 'Description must be at least 20 characters.'],
      maxlength: [2500, 'Description cannot exceed 2500 characters.'],
    },
    category: {
      type: String,
      required: [true, 'Category is required.'],
      enum: VALID_CATEGORIES,
      index: true,
    },
    subcategory: {
      type: String,
      required: [true, 'Subcategory is required.'],
      trim: true,
      validate: {
        validator: function (this: { category?: string }, value: string) {
          if (!this.category) return false;
          return validateCategorySubcategory(this.category, value).valid;
        },
        message: 'Subcategory does not belong to the selected category.',
      },
    },
    price: {
      type: Number,
      required: [true, 'Price is required.'],
      min: [1, 'Price must be greater than 0.'],
      max: [100_000_000, 'Price exceeds maximum allowed limit.'],
      index: true,
    },
    pricePeriod: {
      type: String,
      enum: ['hour', 'day', 'week', 'month'],
      default: 'day',
    },
    currency: { type: String, enum: ['PKR', 'USD'], default: 'PKR' },
    securityDeposit: { type: Number, min: [0, 'Deposit cannot be negative.'], default: 0 },
    location: {
      address: { type: String, required: [true, 'Address is required.'], trim: true, maxlength: 200 },
      city: { type: String, required: [true, 'City is required.'], trim: true, maxlength: 60 },
      province: { type: String, trim: true, maxlength: 60 },
      area: { type: String, trim: true, maxlength: 80 },
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 },
    },
    images: {
      type: [String],
      default: [],
      validate: {
        validator: (arr: string[]) => arr.length <= 6,
        message: 'Maximum 6 images allowed per listing.',
      },
    },
    features: { type: [String], default: [] },
    specifications: { type: Schema.Types.Mixed, default: {} },
    rules: { type: [String], default: [] },
    instantBooking: { type: Boolean, default: false, index: true },
    maxGuests: { type: Number, min: 1, max: 500, default: 2 },
    status: {
      type: String,
      enum: ['active', 'paused', 'draft', 'archived'],
      default: 'active',
      index: true,
    },
    featured: { type: Boolean, default: false },
    rating: { type: Number, min: 0, max: 5, default: 5 },
    reviewCount: { type: Number, min: 0, default: 0 },
    views: { type: Number, min: 0, default: 0 },
    expiresAt: { type: String },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

// Frequently queried compound indexes for indexed backend search, filtering & pagination
ListingSchema.index({ status: 1, deletedAt: 1, category: 1, subcategory: 1, price: 1 });
ListingSchema.index({ status: 1, deletedAt: 1, 'location.city': 1, price: 1 });
ListingSchema.index({ status: 1, deletedAt: 1, instantBooking: 1, price: 1 });
ListingSchema.index({ status: 1, deletedAt: 1, createdAt: -1 });
ListingSchema.index({ status: 1, deletedAt: 1, rating: -1, reviewCount: -1 });
ListingSchema.index({ ownerId: 1, deletedAt: 1, createdAt: -1 });
ListingSchema.index(
  { title: 'text', description: 'text', 'location.city': 'text', subcategory: 'text' },
  { name: 'listing_search_text' }
);

export const ListingModel: Model<unknown> =
  mongoose.models.Listing || mongoose.model('Listing', ListingSchema);
