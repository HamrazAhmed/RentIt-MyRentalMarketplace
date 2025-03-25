import { Router } from 'express';
import {
  createBooking,
  getBookingById,
  listBookings,
  updateBookingStatus,
} from '../controllers/bookingsController';
import { requireAuth, requireRole } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { validateRequest } from '../middleware/validate';
import { createBookingSchema, updateBookingStatusSchema } from '../validators/schemas';

export const bookingRoutes = Router();

const bookingRoles = requireRole('renter', 'owner', 'dual_role', 'admin', 'moderator');

bookingRoutes.get('/', requireAuth, bookingRoles, asyncHandler(listBookings));
bookingRoutes.get('/:id', requireAuth, bookingRoles, asyncHandler(getBookingById));
bookingRoutes.post(
  '/',
  requireAuth,
  requireRole('renter', 'dual_role', 'owner', 'admin'),
  validateRequest({ body: createBookingSchema }),
  asyncHandler(createBooking)
);
bookingRoutes.patch(
  '/:id/status',
  requireAuth,
  bookingRoles,
  validateRequest({ body: updateBookingStatusSchema }),
  asyncHandler(updateBookingStatus)
);
