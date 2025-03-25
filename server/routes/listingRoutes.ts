import { Router } from 'express';
import {
  createListing,
  deleteListing,
  getListingById,
  getOwnerListings,
  listListings,
  patchListingStatus,
  updateListing,
  uploadListingMedia,
} from '../controllers/listingsController';
import { requireAuth, requirePermission, requireRole } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { mediaUpload, verifyUploadedFileSignatures } from '../middleware/upload';
import { validateRequest } from '../middleware/validate';
import {
  createListingSchema,
  listListingsQuerySchema,
  patchListingStatusSchema,
  updateListingSchema,
} from '../validators/schemas';

export const listingRoutes = Router();

listingRoutes.get('/', validateRequest({ query: listListingsQuerySchema }), asyncHandler(listListings));

listingRoutes.get(
  '/mine',
  requireAuth,
  requireRole('owner', 'dual_role', 'admin'),
  asyncHandler(getOwnerListings)
);

listingRoutes.get(
  '/owner/me',
  requireAuth,
  requireRole('owner', 'dual_role', 'admin'),
  asyncHandler(getOwnerListings)
);

listingRoutes.post(
  '/upload',
  requireAuth,
  requireRole('owner', 'dual_role', 'admin'),
  mediaUpload.single('file'),
  verifyUploadedFileSignatures,
  asyncHandler(uploadListingMedia)
);

listingRoutes.get('/:id', asyncHandler(getListingById));

listingRoutes.post(
  '/',
  requireAuth,
  requireRole('owner', 'dual_role', 'admin'),
  requirePermission('createListing'),
  validateRequest({ body: createListingSchema }),
  asyncHandler(createListing)
);

listingRoutes.put(
  '/:id',
  requireAuth,
  requireRole('owner', 'dual_role', 'admin'),
  validateRequest({ body: updateListingSchema }),
  asyncHandler(updateListing)
);

listingRoutes.patch(
  '/:id/status',
  requireAuth,
  requireRole('owner', 'dual_role', 'admin'),
  validateRequest({ body: patchListingStatusSchema }),
  asyncHandler(patchListingStatus)
);

listingRoutes.delete(
  '/:id',
  requireAuth,
  requireRole('owner', 'dual_role', 'admin'),
  asyncHandler(deleteListing)
);
