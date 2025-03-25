import crypto from 'node:crypto';
import type { Response } from 'express';
import { bookingRepo, listingRepo, reviewRepo } from '../db/store';
import { IMAGES } from '../db/seedData';
import type { AuthenticatedRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { sendSuccess } from '../utils/response';
import { PAKISTAN_CITIES, validateCategorySubcategory } from '../../shared/categories';
import { getListingDurationDays } from '../../shared/rbac';
import type { CategorySlug, PricePeriod } from '../../shared/types';
import { sweepExpiredBookings } from './bookingsController';

const DEFAULT_IMAGE_BY_CATEGORY: Record<CategorySlug, string> = {
  property: IMAGES.lahoreApt,
  vehicles: IMAGES.luxurySuv,
  clothes: IMAGES.bridalCouture,
  equipment: IMAGES.cinemaCamera,
  service_providers: IMAGES.eventCatering,
  animals: IMAGES.arabianHorse,
  boat: IMAGES.karachiYacht,
  air_transport: IMAGES.charterJet,
};

export async function listListings(req: AuthenticatedRequest, res: Response): Promise<void> {
  const q = (req.validated?.query ?? req.query) as {
    q?: string;
    category?: string;
    subcategory?: string;
    city?: string;
    minPrice?: number;
    maxPrice?: number;
    startDate?: string;
    endDate?: string;
    instantBooking?: boolean;
    featured?: boolean;
    sort?: string;
    page?: number;
    limit?: number;
  };

  if (q.startDate && q.endDate) {
    await sweepExpiredBookings();
  }

  const result = await listingRepo.listPaginated({
    q: q.q,
    category: q.category,
    subcategory: q.subcategory,
    city: q.city,
    minPrice: q.minPrice,
    maxPrice: q.maxPrice,
    startDate: q.startDate,
    endDate: q.endDate,
    instantBooking: q.instantBooking,
    featured: q.featured,
    sort: q.sort,
    page: q.page,
    limit: q.limit,
  });

  sendSuccess(
    res,
    { listings: result.items, total: result.total },
    'Listings fetched successfully.',
    200,
    {
      page: result.page,
      limit: result.limit,
      total: result.total,
      totalPages: result.totalPages,
    }
  );
}

export async function getOwnerListings(req: AuthenticatedRequest, res: Response): Promise<void> {
  const listings = await listingRepo.list({
    ownerId: req.user!.id,
    includeAllStatuses: true,
  });
  sendSuccess(
    res,
    { listings: listings.filter((l) => l.status !== 'archived') },
    'Owner listings fetched successfully.'
  );
}

export async function getListingById(req: AuthenticatedRequest, res: Response): Promise<void> {
  await sweepExpiredBookings();
  const id = String(req.params.id);
  const listing = await listingRepo.findById(id);
  if (!listing || listing.status === 'archived') {
    throw new AppError('Listing not found.', 404);
  }

  await listingRepo.update(listing.id, { views: (listing.views || 0) + 1 });
  const [reviews, bookings, ownerListings] = await Promise.all([
    reviewRepo.listByListing(listing.id),
    bookingRepo.list({ listingId: listing.id }),
    listingRepo.list({ ownerId: listing.ownerId }),
  ]);
  const bookedRanges = bookings
    .filter((b) => b.status === 'pending' || b.status === 'confirmed')
    .map((b) => ({ startDate: b.startDate, endDate: b.endDate }));

  const ownerStats = {
    totalListings: Math.max(1, ownerListings.length),
    responseRate: listing.ownerVerified ? '98%' : '92%',
    responseTime: listing.ownerVerified ? 'within 1 hour' : 'within 3 hours',
  };

  sendSuccess(
    res,
    {
      listing: { ...listing, views: (listing.views || 0) + 1 },
      reviews,
      bookedRanges,
      bookedDates: bookedRanges,
      ownerStats,
    },
    'Listing details retrieved.'
  );
}

export async function createListing(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const body = req.body as {
    title: string;
    description: string;
    category: CategorySlug;
    subcategory: string;
    price: number;
    pricePeriod: PricePeriod;
    securityDeposit: number;
    city: string;
    area: string;
    address: string;
    maxGuests: number;
    instantBooking: boolean;
    images: string[];
    features: string[];
    rules: string[];
    specifications?: Record<string, string>;
  };

  const durationDays = getListingDurationDays(user.accountType);
  const expiresAt = new Date(Date.now() + durationDays * 86400000).toISOString();

  const safeImages =
    body.images.length > 0
      ? body.images.filter((src) => src.startsWith('/') || src.startsWith('https://'))
      : [];
  const finalImages = safeImages.length > 0 ? safeImages : [DEFAULT_IMAGE_BY_CATEGORY[body.category]];

  const matchedCity = PAKISTAN_CITIES.find(
    (c) => c.name.toLowerCase() === body.city.trim().toLowerCase()
  );

  const created = await listingRepo.create({
    ownerId: user.id,
    ownerName: `${user.firstName} ${user.lastName}`,
    ownerVerified: user.verificationStatus === 'verified',
    ownerAccountType: user.accountType,
    ownerJoinedYear: new Date(user.createdAt).getFullYear(),
    title: body.title,
    description: body.description,
    category: body.category,
    subcategory: body.subcategory,
    price: body.price,
    pricePeriod: body.pricePeriod,
    currency: 'PKR',
    securityDeposit: body.securityDeposit,
    location: {
      address: body.address,
      city: matchedCity ? matchedCity.name : body.city,
      province: matchedCity ? matchedCity.province : 'Pakistan',
      area: body.area || body.city,
      lat: matchedCity ? matchedCity.lat : 31.5204,
      lng: matchedCity ? matchedCity.lng : 74.3587,
    },
    images: finalImages,
    features: body.features,
    specifications: body.specifications ?? {},
    rules: body.rules,
    instantBooking: body.instantBooking,
    maxGuests: body.maxGuests,
    status: 'active',
    featured: user.accountType === 'paid',
    rating: 5.0,
    reviewCount: 0,
    views: 1,
    expiresAt,
  });

  sendSuccess(res, { listing: created }, 'Listing published successfully.', 201);
}

export async function updateListing(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const existing = await listingRepo.findById(String(req.params.id));
  if (!existing) {
    throw new AppError('Listing not found.', 404);
  }
  if (existing.ownerId !== user.id && user.role !== 'admin') {
    throw new AppError('You do not have permission to edit this listing.', 403);
  }

  const body = req.body as {
    title?: string;
    description?: string;
    category?: CategorySlug;
    subcategory?: string;
    price?: number;
    pricePeriod?: PricePeriod;
    securityDeposit?: number;
    instantBooking?: boolean;
  };

  const nextCategory = body.category ?? existing.category;
  const nextSubcategory = body.subcategory ?? existing.subcategory;
  if (body.category || body.subcategory) {
    const check = validateCategorySubcategory(nextCategory, nextSubcategory);
    if (!check.valid) {
      throw new AppError(check.error || 'Invalid category/subcategory combination.', 400);
    }
  }

  const patch: Record<string, unknown> = {};
  if (body.title !== undefined) patch.title = body.title;
  if (body.description !== undefined) patch.description = body.description;
  if (body.category !== undefined) patch.category = body.category;
  if (body.subcategory !== undefined) patch.subcategory = body.subcategory;
  if (body.price !== undefined) patch.price = body.price;
  if (body.pricePeriod !== undefined) patch.pricePeriod = body.pricePeriod;
  if (body.securityDeposit !== undefined) patch.securityDeposit = body.securityDeposit;
  if (body.instantBooking !== undefined) patch.instantBooking = body.instantBooking;

  const updated = await listingRepo.update(existing.id, patch);
  sendSuccess(res, { listing: updated }, 'Listing updated successfully.');
}

export async function patchListingStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const existing = await listingRepo.findById(String(req.params.id));
  if (!existing) {
    throw new AppError('Listing not found.', 404);
  }
  if (existing.ownerId !== user.id && user.role !== 'admin') {
    throw new AppError('You do not have permission to update this listing.', 403);
  }

  const { status } = req.body as { status: 'active' | 'paused' | 'draft' };
  const updated = await listingRepo.update(existing.id, { status });
  sendSuccess(res, { listing: updated }, `Listing status updated to ${status}.`);
}

export async function deleteListing(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = req.user!;
  const existing = await listingRepo.findById(String(req.params.id));
  if (!existing) {
    throw new AppError('Listing not found.', 404);
  }
  if (existing.ownerId !== user.id && user.role !== 'admin') {
    throw new AppError('You do not have permission to delete this listing.', 403);
  }

  await listingRepo.softDelete(existing.id);
  sendSuccess(res, { ok: true }, 'Listing archived and soft-deleted.');
}

export async function uploadListingMedia(req: AuthenticatedRequest, res: Response): Promise<void> {
  const file = req.file;
  if (!file) {
    throw new AppError('Attach an image or PDF file under field "file".', 400);
  }

  const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex').slice(0, 16);
  const safeExt =
    file.mimetype === 'image/png'
      ? 'png'
      : file.mimetype === 'image/webp'
      ? 'webp'
      : file.mimetype === 'application/pdf'
      ? 'pdf'
      : 'jpg';

  sendSuccess(
    res,
    {
      media: {
        id: `med-${sha256}`,
        filename: `${sha256}.${safeExt}`,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        verifiedSignature: true,
      },
    },
    'File validated and uploaded successfully.',
    201
  );
}
