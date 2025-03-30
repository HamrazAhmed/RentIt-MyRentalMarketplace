import { Router } from 'express';
import { CATEGORIES } from '../../shared/categories';
import { checkDatabaseHealth } from '../config/db';
import { asyncHandler } from '../middleware/errorHandler';
import { sendSuccess } from '../utils/response';
import { adminRoutes } from './adminRoutes';
import { authRoutes } from './authRoutes';
import { bookingRoutes } from './bookingRoutes';
import { listingRoutes } from './listingRoutes';
import { paymentRoutes } from './paymentRoutes';
import { profileRoutes } from './profileRoutes';
import {
  adRoutes,
  conversationRoutes,
  dashboardRoutes,
  disputeRoutes,
  emergencyRoutes,
  notificationRoutes,
  reviewRoutes,
  subscriptionRoutes,
  supportRoutes,
} from './socialRoutes';

export const v1Router = Router();

const healthHandler = asyncHandler(async (_req, res) => {
  const dbHealth = await checkDatabaseHealth();
  const payload = {
    status: dbHealth.healthy ? 'ok' : 'degraded',
    service: 'MyRental Marketplace API',
    version: 'v1',
    database: dbHealth.mode,
    databaseHealth: dbHealth,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };

  if (!dbHealth.healthy) {
    res.status(503).json({
      success: false,
      data: payload,
      message: 'Database connectivity check failed.',
      error: dbHealth.error || 'Service degraded.',
    });
    return;
  }

  sendSuccess(res, payload, 'API healthy.');
});

v1Router.get('/health', healthHandler);
v1Router.get('/health/ready', healthHandler);

v1Router.get('/categories', (_req, res) => {
  sendSuccess(res, { categories: CATEGORIES }, 'Categories retrieved.');
});

v1Router.use('/auth', authRoutes);
v1Router.use('/profile', profileRoutes);
v1Router.use('/listings', listingRoutes);
v1Router.use('/bookings', bookingRoutes);
v1Router.use('/payments', paymentRoutes);
v1Router.use('/reviews', reviewRoutes);
v1Router.use('/conversations', conversationRoutes);
v1Router.use('/dashboard', dashboardRoutes);
v1Router.use('/subscriptions', subscriptionRoutes);
v1Router.use('/emergency-contacts', emergencyRoutes);
v1Router.use('/disputes', disputeRoutes);
v1Router.use('/notifications', notificationRoutes);
v1Router.use('/support', supportRoutes);
v1Router.use('/admin', adminRoutes);
v1Router.use('/ads', adRoutes);
v1Router.use('/ad-display', adRoutes);
