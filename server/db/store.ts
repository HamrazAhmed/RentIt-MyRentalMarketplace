import crypto from 'node:crypto';
import type mongoose from 'mongoose';
import { isMongoConnected } from '../config/db';
import { logger } from '../config/logger';
import {
  createSeedData,
  type StoredBooking,
  type StoredConversation,
  type StoredDispute,
  type StoredListing,
  type StoredPayment,
  type StoredUser,
} from './seedData';
import {
  AdModel,
  AdminAuditLogModel,
  BookingModel,
  ConversationModel,
  DisputeModel,
  EmergencyContactModel,
  ListingModel,
  MessageModel,
  NotificationModel,
  PaymentModel,
  ReviewModel,
  UserModel,
} from '../models/index';
import type {
  AdDTO,
  AdminAuditLogDTO,
  BookingDTO,
  ConversationDTO,
  DisputeDTO,
  EmergencyContactDTO,
  ListingDTO,
  MessageDTO,
  NotificationDTO,
  PaymentDTO,
  ReviewDTO,
  UserDTO,
} from '../../shared/types';

import { hasDateOverlap } from '../../shared/pricing';

// In-memory store initialized deterministically once per server process
const mem = createSeedData();

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sanitizeUser(user: StoredUser): UserDTO {
  const { passwordHash: _ignoredPwd, refreshTokenHashes: _ignoredTokens, ...safe } = user;
  return safe;
}

export function sanitizeListing(listing: StoredListing): ListingDTO {
  const { deletedAt: _ignoredDeleted, ...safe } = listing;
  return safe;
}

export function sanitizeDispute(dispute: StoredDispute): DisputeDTO {
  const { deletedAt: _ignoredDeleted, ...safe } = dispute;
  return { ...safe, evidence: safe.evidence ?? [] };
}

function docToId(doc: Record<string, unknown>): string {
  if (typeof doc.id === 'string' && doc.id) return doc.id;
  if (doc._id) return String(doc._id);
  return crypto.randomUUID();
}

function mapDoc<T>(doc: unknown): T {
  const plain =
    doc && typeof (doc as { toObject?: () => Record<string, unknown> }).toObject === 'function'
      ? (doc as { toObject: () => Record<string, unknown> }).toObject()
      : (doc as Record<string, unknown>);
  const id = docToId(plain);
  const { _id: _omitId, __v: _omitV, ...rest } = plain;
  return { id, ...rest } as T;
}

export async function ensureSeededMongo(): Promise<void> {
  if (!isMongoConnected()) return;
  const userCount = await UserModel.countDocuments();
  if (userCount === 0) {
    await UserModel.insertMany(mem.users);
    await ListingModel.insertMany(mem.listings);
    await BookingModel.insertMany(mem.bookings);
    await PaymentModel.insertMany(mem.payments);
    await ReviewModel.insertMany(mem.reviews);
    await ConversationModel.insertMany(mem.conversations);
    await MessageModel.insertMany(mem.messages);
    await EmergencyContactModel.insertMany(mem.emergencyContacts);
    await DisputeModel.insertMany(mem.disputes);
    await AdModel.insertMany(mem.ads);
    await NotificationModel.insertMany(mem.notifications);
    await AdminAuditLogModel.insertMany(mem.auditLogs);
    logger.info('Seeded initial MyRental collections in MongoDB.');
  }
}

// --- USERS ---
export const userRepo = {
  async findByEmail(email: string): Promise<StoredUser | null> {
    const normalized = email.trim().toLowerCase();
    if (isMongoConnected()) {
      const doc = await UserModel.findOne({ email: normalized });
      return doc ? mapDoc<StoredUser>(doc) : null;
    }
    return mem.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
  },

  async findById(id: string): Promise<StoredUser | null> {
    if (isMongoConnected()) {
      const doc = await UserModel.findById(id).catch(() => null);
      return doc ? mapDoc<StoredUser>(doc) : null;
    }
    return mem.users.find((u) => u.id === id) ?? null;
  },

  async listAll(): Promise<UserDTO[]> {
    if (isMongoConnected()) {
      const docs = await UserModel.find().sort({ createdAt: -1 });
      return docs.map((d) => sanitizeUser(mapDoc<StoredUser>(d)));
    }
    return mem.users.map(sanitizeUser);
  },

  async create(input: Omit<StoredUser, 'id' | 'createdAt'>): Promise<StoredUser> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await UserModel.create({ ...input, refreshTokenHashes: [] });
      return mapDoc<StoredUser>(doc);
    }
    const created: StoredUser = {
      ...input,
      refreshTokenHashes: [],
      id: `usr-${crypto.randomBytes(4).toString('hex')}`,
      createdAt: now,
    };
    mem.users.push(created);
    return created;
  },

  async update(id: string, patch: Partial<StoredUser>): Promise<StoredUser | null> {
    if (isMongoConnected()) {
      const doc = await UserModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).catch(() => null);
      return doc ? mapDoc<StoredUser>(doc) : null;
    }
    const idx = mem.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    mem.users[idx] = { ...mem.users[idx], ...patch };
    return mem.users[idx];
  },

  async addRefreshTokenHash(userId: string, tokenHash: string, ttlDays = 7): Promise<void> {
    const expiresAt = new Date(Date.now() + ttlDays * 86400000).toISOString();
    if (isMongoConnected()) {
      await UserModel.findByIdAndUpdate(userId, {
        $push: {
          refreshTokenHashes: {
            $each: [{ tokenHash, expiresAt }],
            $slice: -10,
          },
        },
      }).catch(() => null);
      return;
    }
    const user = mem.users.find((u) => u.id === userId);
    if (!user) return;
    const now = Date.now();
    const active = (user.refreshTokenHashes ?? []).filter(
      (t) => new Date(t.expiresAt).getTime() > now
    );
    active.push({ tokenHash, expiresAt });
    user.refreshTokenHashes = active.slice(-10);
  },

  async hasRefreshTokenHash(userId: string, tokenHash: string): Promise<boolean> {
    const user = await this.findById(userId);
    if (!user || !user.refreshTokenHashes) return false;
    const now = Date.now();
    return user.refreshTokenHashes.some(
      (entry) => entry.tokenHash === tokenHash && new Date(entry.expiresAt).getTime() > now
    );
  },

  async revokeRefreshTokenHash(userId: string, tokenHash: string): Promise<void> {
    if (isMongoConnected()) {
      await UserModel.findByIdAndUpdate(userId, {
        $pull: { refreshTokenHashes: { tokenHash } },
      }).catch(() => null);
      return;
    }
    const user = mem.users.find((u) => u.id === userId);
    if (!user || !user.refreshTokenHashes) return;
    user.refreshTokenHashes = user.refreshTokenHashes.filter((t) => t.tokenHash !== tokenHash);
  },

  async revokeAllRefreshTokens(userId: string): Promise<void> {
    if (isMongoConnected()) {
      await UserModel.findByIdAndUpdate(userId, { $set: { refreshTokenHashes: [] } }).catch(() => null);
      return;
    }
    const user = mem.users.find((u) => u.id === userId);
    if (user) user.refreshTokenHashes = [];
  },
};

// --- LISTINGS ---
export interface ListingFilterOptions {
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
  ownerId?: string;
  includeAllStatuses?: boolean;
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'rating' | string;
  page?: number;
  limit?: number;
}

export interface PaginatedListingsResult {
  items: ListingDTO[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const listingRepo = {
  async listPaginated(filters?: ListingFilterOptions): Promise<PaginatedListingsResult> {
    const page = Math.max(1, filters?.page ?? 1);
    const limit = Math.min(50, Math.max(1, filters?.limit ?? 12));
    const skip = (page - 1) * limit;
    const hasAvailabilityRange = Boolean(filters?.startDate && filters?.endDate);

    if (isMongoConnected()) {
      const andClauses: Record<string, unknown>[] = [{ deletedAt: null }];
      if (!filters?.includeAllStatuses) andClauses.push({ status: 'active' });
      if (filters?.ownerId) andClauses.push({ ownerId: filters.ownerId });
      if (filters?.category) andClauses.push({ category: filters.category });
      if (filters?.subcategory) {
        andClauses.push({
          subcategory: { $regex: `^${escapeRegex(filters.subcategory.trim())}$`, $options: 'i' },
        });
      }
      if (filters?.instantBooking) andClauses.push({ instantBooking: true });
      if (filters?.featured) andClauses.push({ featured: true });

      if (typeof filters?.minPrice === 'number' || typeof filters?.maxPrice === 'number') {
        const priceRange: Record<string, number> = {};
        if (typeof filters.minPrice === 'number' && !Number.isNaN(filters.minPrice)) {
          priceRange.$gte = filters.minPrice;
        }
        if (typeof filters.maxPrice === 'number' && !Number.isNaN(filters.maxPrice)) {
          priceRange.$lte = filters.maxPrice;
        }
        if (Object.keys(priceRange).length > 0) {
          andClauses.push({ price: priceRange });
        }
      }

      if (filters?.city?.trim()) {
        const cityRegex = { $regex: escapeRegex(filters.city.trim()), $options: 'i' };
        andClauses.push({
          $or: [
            { 'location.city': cityRegex },
            { 'location.area': cityRegex },
            { 'location.address': cityRegex },
          ],
        });
      }

      if (filters?.q?.trim()) {
        const qRegex = { $regex: escapeRegex(filters.q.trim()), $options: 'i' };
        andClauses.push({
          $or: [
            { title: qRegex },
            { description: qRegex },
            { 'location.city': qRegex },
            { 'location.area': qRegex },
            { subcategory: qRegex },
            { category: qRegex },
          ],
        });
      }

      if (hasAvailabilityRange && filters?.startDate && filters?.endDate) {
        const unavailableIds = (await BookingModel.distinct('listingId', {
          status: { $in: ['pending', 'confirmed', 'active'] },
          startDate: { $lt: filters.endDate },
          endDate: { $gt: filters.startDate },
        })) as string[];
        if (unavailableIds.length > 0) {
          andClauses.push({ _id: { $nin: unavailableIds } });
        }
      }

      const query = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };

      let mongoSort: Record<string, 1 | -1>;
      switch (filters?.sort) {
        case 'price_asc':
          mongoSort = { price: 1, createdAt: -1 };
          break;
        case 'price_desc':
          mongoSort = { price: -1, createdAt: -1 };
          break;
        case 'rating':
          mongoSort = { rating: -1, reviewCount: -1, createdAt: -1 };
          break;
        default:
          mongoSort = { createdAt: -1 };
      }

      const [docs, total] = await Promise.all([
        ListingModel.find(query).sort(mongoSort).skip(skip).limit(limit),
        ListingModel.countDocuments(query),
      ]);

      const totalPages = Math.max(1, Math.ceil(total / limit));
      const items = docs.map((d) => sanitizeListing(mapDoc<StoredListing>(d)));
      return { items, total, page, limit, totalPages };
    }

    // In-memory fallback (when MONGODB_URI is unset in local dev / tests)
    let items: StoredListing[] = mem.listings.filter((l) => !l.deletedAt);
    if (!filters?.includeAllStatuses) {
      items = items.filter((l) => l.status === 'active');
    }
    if (filters?.ownerId) {
      items = items.filter((l) => l.ownerId === filters.ownerId);
    }
    if (filters?.category) {
      items = items.filter((l) => l.category === filters.category);
    }
    if (typeof filters?.minPrice === 'number' && !Number.isNaN(filters.minPrice)) {
      items = items.filter((l) => l.price >= filters.minPrice!);
    }
    if (typeof filters?.maxPrice === 'number' && !Number.isNaN(filters.maxPrice)) {
      items = items.filter((l) => l.price <= filters.maxPrice!);
    }
    if (filters?.instantBooking) {
      items = items.filter((l) => l.instantBooking);
    }
    if (filters?.featured) {
      items = items.filter((l) => l.featured);
    }
    if (filters?.subcategory) {
      const sub = filters.subcategory.toLowerCase();
      items = items.filter((l) => l.subcategory.toLowerCase() === sub);
    }
    if (filters?.city) {
      const city = filters.city.toLowerCase();
      items = items.filter(
        (l) =>
          l.location.city.toLowerCase().includes(city) ||
          (l.location.area ?? '').toLowerCase().includes(city) ||
          l.location.address.toLowerCase().includes(city)
      );
    }
    if (filters?.q) {
      const q = filters.q.toLowerCase();
      items = items.filter(
        (l) =>
          l.title.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q) ||
          l.location.city.toLowerCase().includes(q) ||
          (l.location.area ?? '').toLowerCase().includes(q) ||
          l.subcategory.toLowerCase().includes(q) ||
          l.category.toLowerCase().includes(q)
      );
    }
    if (hasAvailabilityRange && filters?.startDate && filters?.endDate) {
      const blockedIds = new Set(
        mem.bookings
          .filter(
            (b) =>
              ['pending', 'confirmed', 'active'].includes(b.status) &&
              hasDateOverlap(filters.startDate!, filters.endDate!, b.startDate, b.endDate)
          )
          .map((b) => b.listingId)
      );
      items = items.filter((l) => !blockedIds.has(l.id));
    }

    switch (filters?.sort) {
      case 'price_asc':
        items.sort((a, b) => a.price - b.price);
        break;
      case 'price_desc':
        items.sort((a, b) => b.price - a.price);
        break;
      case 'rating':
        items.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
        break;
      default:
        items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const sliced = items.slice(skip, skip + limit).map(sanitizeListing);

    return { items: sliced, total, page, limit, totalPages };
  },

  async list(filters?: ListingFilterOptions): Promise<ListingDTO[]> {
    const result = await this.listPaginated({ ...filters, page: 1, limit: 50 });
    return result.items;
  },

  async findById(id: string): Promise<ListingDTO | null> {
    if (isMongoConnected()) {
      const doc = await ListingModel.findOne({ _id: id, deletedAt: null }).catch(() => null);
      return doc ? sanitizeListing(mapDoc<StoredListing>(doc)) : null;
    }
    const found = mem.listings.find((l) => l.id === id && !l.deletedAt);
    return found ? sanitizeListing(found) : null;
  },

  async create(input: Omit<ListingDTO, 'id' | 'createdAt'>): Promise<ListingDTO> {
    if (isMongoConnected()) {
      const doc = await ListingModel.create({ ...input, deletedAt: null });
      return sanitizeListing(mapDoc<StoredListing>(doc));
    }
    const created: StoredListing = {
      ...input,
      id: `lst-${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
      deletedAt: null,
    };
    mem.listings.unshift(created);
    return sanitizeListing(created);
  },

  async update(id: string, patch: Partial<ListingDTO>): Promise<ListingDTO | null> {
    if (isMongoConnected()) {
      const doc = await ListingModel.findOneAndUpdate(
        { _id: id, deletedAt: null },
        { $set: patch },
        { new: true, runValidators: true }
      ).catch(() => null);
      return doc ? sanitizeListing(mapDoc<StoredListing>(doc)) : null;
    }
    const idx = mem.listings.findIndex((l) => l.id === id && !l.deletedAt);
    if (idx === -1) return null;
    mem.listings[idx] = { ...mem.listings[idx], ...patch };
    return sanitizeListing(mem.listings[idx]);
  },

  async softDelete(id: string): Promise<boolean> {
    const deletedAt = new Date().toISOString();
    if (isMongoConnected()) {
      const res = await ListingModel.findOneAndUpdate(
        { _id: id, deletedAt: null },
        { $set: { status: 'archived', deletedAt } }
      ).catch(() => null);
      return Boolean(res);
    }
    const idx = mem.listings.findIndex((l) => l.id === id && !l.deletedAt);
    if (idx === -1) return false;
    mem.listings[idx].status = 'archived';
    mem.listings[idx].deletedAt = deletedAt;
    return true;
  },

  async updateOwnerVerified(ownerId: string, verified: boolean): Promise<void> {
    if (isMongoConnected()) {
      await ListingModel.updateMany({ ownerId, deletedAt: null }, { $set: { ownerVerified: verified } });
      return;
    }
    for (const listing of mem.listings) {
      if (listing.ownerId === ownerId && !listing.deletedAt) {
        listing.ownerVerified = verified;
      }
    }
  },
};

// --- BOOKINGS ---
export const bookingRepo = {
  async list(filter?: { renterId?: string; ownerId?: string; listingId?: string }): Promise<BookingDTO[]> {
    let items: StoredBooking[];
    if (isMongoConnected()) {
      const query: Record<string, unknown> = {};
      if (filter?.renterId) query.renterId = filter.renterId;
      if (filter?.ownerId) query.ownerId = filter.ownerId;
      if (filter?.listingId) query.listingId = filter.listingId;
      const docs = await BookingModel.find(query).sort({ createdAt: -1 });
      items = docs.map((d) => mapDoc<StoredBooking>(d));
    } else {
      items = [...mem.bookings];
      if (filter?.renterId) items = items.filter((b) => b.renterId === filter.renterId);
      if (filter?.ownerId) items = items.filter((b) => b.ownerId === filter.ownerId);
      if (filter?.listingId) items = items.filter((b) => b.listingId === filter.listingId);
    }
    return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async findById(id: string): Promise<BookingDTO | null> {
    if (isMongoConnected()) {
      const doc = await BookingModel.findById(id).catch(() => null);
      return doc ? mapDoc<BookingDTO>(doc) : null;
    }
    return mem.bookings.find((b) => b.id === id) ?? null;
  },

  async findByIdempotencyKey(idempotencyKey: string, renterId: string): Promise<BookingDTO | null> {
    if (!idempotencyKey) return null;
    if (isMongoConnected()) {
      const doc = await BookingModel.findOne({ idempotencyKey, renterId });
      return doc ? mapDoc<BookingDTO>(doc) : null;
    }
    return mem.bookings.find((b) => b.idempotencyKey === idempotencyKey && b.renterId === renterId) ?? null;
  },

  async create(
    input: Omit<StoredBooking, 'id' | 'createdAt'>,
    session?: mongoose.ClientSession
  ): Promise<BookingDTO> {
    if (isMongoConnected()) {
      if (session) {
        const docs = await BookingModel.create([input] as never[], { session });
        return mapDoc<BookingDTO>(docs[0]);
      }
      const doc = await BookingModel.create(input);
      return mapDoc<BookingDTO>(doc);
    }
    const created: StoredBooking = {
      ...input,
      id: `bkg-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      createdAt: new Date().toISOString(),
    };
    mem.bookings.unshift(created);
    return created;
  },

  async update(id: string, patch: Partial<BookingDTO>): Promise<BookingDTO | null> {
    if (isMongoConnected()) {
      const doc = await BookingModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).catch(() => null);
      return doc ? mapDoc<BookingDTO>(doc) : null;
    }
    const idx = mem.bookings.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    mem.bookings[idx] = { ...mem.bookings[idx], ...patch };
    return mem.bookings[idx];
  },

  /**
   * Transitions unpaid or payment-failed bookings past their `expiresAt` deadline
   * into `status: 'expired'`, automatically releasing calendar availability.
   */
  async expireStalePendingBookings(nowIso = new Date().toISOString()): Promise<BookingDTO[]> {
    const nowMs = new Date(nowIso).getTime();
    if (isMongoConnected()) {
      const staleDocs = await BookingModel.find({
        status: { $in: ['pending', 'confirmed'] },
        paymentStatus: { $in: ['pending', 'failed'] },
        expiresAt: { $ne: null, $lte: nowIso },
      });
      if (staleDocs.length === 0) return [];
      const ids = staleDocs.map((d) => d._id);
      await BookingModel.updateMany(
        { _id: { $in: ids } },
        {
          $set: {
            status: 'expired',
            cancelledAt: nowIso,
            cancelledBy: 'system',
            cancellationReason: 'Unpaid booking expired automatically after payment window elapsed.',
          },
        }
      );
      return staleDocs.map((d) => ({
        ...mapDoc<BookingDTO>(d),
        status: 'expired',
        cancelledAt: nowIso,
        cancelledBy: 'system',
        cancellationReason: 'Unpaid booking expired automatically after payment window elapsed.',
      }));
    }

    const expired: BookingDTO[] = [];
    for (const b of mem.bookings) {
      if (
        (b.status === 'pending' || b.status === 'confirmed') &&
        (b.paymentStatus === 'pending' || b.paymentStatus === 'failed') &&
        b.expiresAt &&
        new Date(b.expiresAt).getTime() <= nowMs
      ) {
        b.status = 'expired';
        b.cancelledAt = nowIso;
        b.cancelledBy = 'system';
        b.cancellationReason = 'Unpaid booking expired automatically after payment window elapsed.';
        expired.push({ ...b });
      }
    }
    return expired;
  },
};

// --- PAYMENTS ---
export const paymentRepo = {
  async listAll(): Promise<StoredPayment[]> {
    if (isMongoConnected()) {
      const docs = await PaymentModel.find().sort({ createdAt: -1 });
      return docs.map((d) => mapDoc<StoredPayment>(d));
    }
    return [...mem.payments].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async create(input: Omit<StoredPayment, 'id' | 'createdAt'>): Promise<StoredPayment> {
    if (isMongoConnected()) {
      const doc = await PaymentModel.create(input);
      return mapDoc<StoredPayment>(doc);
    }
    const created: StoredPayment = {
      ...input,
      webhookEvents: input.webhookEvents ?? [],
      id: `pay-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      createdAt: new Date().toISOString(),
    };
    mem.payments.unshift(created);
    return created;
  },

  async findById(id: string): Promise<StoredPayment | null> {
    if (isMongoConnected()) {
      const doc = await PaymentModel.findById(id).catch(() => null);
      return doc ? mapDoc<StoredPayment>(doc) : null;
    }
    return mem.payments.find((p) => p.id === id) ?? null;
  },

  async findByBookingId(bookingId: string): Promise<StoredPayment | null> {
    if (isMongoConnected()) {
      const doc = await PaymentModel.findOne({ bookingId }).sort({ createdAt: -1 });
      return doc ? mapDoc<StoredPayment>(doc) : null;
    }
    return mem.payments.find((p) => p.bookingId === bookingId) ?? null;
  },

  async findByTransactionRef(transactionRef: string): Promise<StoredPayment | null> {
    if (isMongoConnected()) {
      const doc = await PaymentModel.findOne({ transactionRef });
      return doc ? mapDoc<StoredPayment>(doc) : null;
    }
    return mem.payments.find((p) => p.transactionRef === transactionRef) ?? null;
  },

  async update(id: string, patch: Partial<StoredPayment>): Promise<StoredPayment | null> {
    if (isMongoConnected()) {
      const doc = await PaymentModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).catch(() => null);
      return doc ? mapDoc<StoredPayment>(doc) : null;
    }
    const idx = mem.payments.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    mem.payments[idx] = { ...mem.payments[idx], ...patch };
    return mem.payments[idx];
  },

  async recordWebhookEvent(paymentId: string, eventId: string): Promise<void> {
    if (isMongoConnected()) {
      await PaymentModel.findByIdAndUpdate(paymentId, {
        $addToSet: { webhookEvents: eventId },
      }).catch(() => null);
      return;
    }
    const target = mem.payments.find((p) => p.id === paymentId);
    if (target) {
      target.webhookEvents = target.webhookEvents ?? [];
      if (!target.webhookEvents.includes(eventId)) {
        target.webhookEvents.push(eventId);
      }
    }
  },
};

// --- REVIEWS ---
export const reviewRepo = {
  async listByListing(listingId: string): Promise<ReviewDTO[]> {
    if (isMongoConnected()) {
      const docs = await ReviewModel.find({ listingId }).sort({ createdAt: -1 });
      return docs.map((d) => mapDoc<ReviewDTO>(d));
    }
    return mem.reviews
      .filter((r) => r.listingId === listingId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async findById(id: string): Promise<ReviewDTO | null> {
    if (isMongoConnected()) {
      const doc = await ReviewModel.findById(id).catch(() => null);
      return doc ? mapDoc<ReviewDTO>(doc) : null;
    }
    return mem.reviews.find((r) => r.id === id) ?? null;
  },

  async findByBookingId(bookingId: string): Promise<ReviewDTO | null> {
    if (isMongoConnected()) {
      const doc = await ReviewModel.findOne({ bookingId });
      return doc ? mapDoc<ReviewDTO>(doc) : null;
    }
    return mem.reviews.find((r) => r.bookingId === bookingId) ?? null;
  },

  async create(input: Omit<ReviewDTO, 'id' | 'createdAt'>): Promise<ReviewDTO> {
    if (isMongoConnected()) {
      const doc = await ReviewModel.create(input);
      return mapDoc<ReviewDTO>(doc);
    }
    const created: ReviewDTO = {
      ...input,
      id: `rev-${crypto.randomBytes(3).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    mem.reviews.unshift(created);
    return created;
  },

  async update(id: string, patch: Partial<ReviewDTO>): Promise<ReviewDTO | null> {
    if (isMongoConnected()) {
      const doc = await ReviewModel.findByIdAndUpdate(id, { $set: patch }, { new: true }).catch(() => null);
      return doc ? mapDoc<ReviewDTO>(doc) : null;
    }
    const idx = mem.reviews.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    mem.reviews[idx] = { ...mem.reviews[idx], ...patch };
    return mem.reviews[idx];
  },
};

// --- CONVERSATIONS & MESSAGES ---
export const conversationRepo = {
  async listForUser(userId: string): Promise<ConversationDTO[]> {
    let convs: StoredConversation[];
    if (isMongoConnected()) {
      const docs = await ConversationModel.find({ participantIds: userId }).sort({ lastMessageAt: -1 });
      convs = docs.map((d) => mapDoc<StoredConversation>(d));
    } else {
      convs = mem.conversations
        .filter((c) => c.participantIds.includes(userId))
        .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
    }
    const result: ConversationDTO[] = [];
    for (const c of convs) {
      const msgs = await this.getMessages(c.id);
      const unreadCount = msgs.filter((m) => !m.read && m.senderId !== userId).length;
      const { participantIds: _ids, ...dto } = c;
      result.push({ ...dto, unreadCount });
    }
    return result;
  },

  async findById(id: string): Promise<StoredConversation | null> {
    if (isMongoConnected()) {
      const doc = await ConversationModel.findById(id).catch(() => null);
      return doc ? mapDoc<StoredConversation>(doc) : null;
    }
    return mem.conversations.find((c) => c.id === id) ?? null;
  },

  async findOrCreate(params: {
    userA: StoredUser;
    userB: StoredUser;
    listing?: ListingDTO | null;
    bookingId?: string;
  }): Promise<StoredConversation> {
    if (!isMongoConnected()) {
      const existing = mem.conversations.find(
        (c) =>
          c.participantIds.includes(params.userA.id) &&
          c.participantIds.includes(params.userB.id) &&
          (!params.listing || c.listingId === params.listing.id)
      );
      if (existing) return existing;
    } else {
      const query: Record<string, unknown> = {
        participantIds: { $all: [params.userA.id, params.userB.id] },
      };
      if (params.listing) query.listingId = params.listing.id;
      const found = await ConversationModel.findOne(query);
      if (found) return mapDoc<StoredConversation>(found);
    }

    const payload: Omit<StoredConversation, 'id'> = {
      listingId: params.listing?.id,
      listingTitle: params.listing?.title,
      listingImage: params.listing?.images[0],
      bookingId: params.bookingId,
      participantIds: [params.userA.id, params.userB.id],
      participants: [
        {
          id: params.userA.id,
          name: `${params.userA.firstName} ${params.userA.lastName}`,
          verified: params.userA.verificationStatus === 'verified',
          role: params.userA.role,
        },
        {
          id: params.userB.id,
          name: `${params.userB.firstName} ${params.userB.lastName}`,
          verified: params.userB.verificationStatus === 'verified',
          role: params.userB.role,
        },
      ],
      lastMessage: 'Conversation started',
      lastMessageAt: new Date().toISOString(),
      unreadCount: 0,
    };

    if (isMongoConnected()) {
      const doc = await ConversationModel.create(payload);
      return mapDoc<StoredConversation>(doc);
    }
    const created: StoredConversation = {
      ...payload,
      id: `conv-${crypto.randomBytes(3).toString('hex')}`,
    };
    mem.conversations.unshift(created);
    return created;
  },

  async getMessages(conversationId: string): Promise<MessageDTO[]> {
    if (isMongoConnected()) {
      const docs = await MessageModel.find({ conversationId }).sort({ createdAt: 1 });
      return docs.map((d) => mapDoc<MessageDTO>(d));
    }
    return mem.messages
      .filter((m) => m.conversationId === conversationId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  },

  async markRead(conversationId: string, readerId: string): Promise<void> {
    if (isMongoConnected()) {
      await MessageModel.updateMany({ conversationId, senderId: { $ne: readerId } }, { $set: { read: true } });
      return;
    }
    for (const msg of mem.messages) {
      if (msg.conversationId === conversationId && msg.senderId !== readerId) {
        msg.read = true;
      }
    }
  },

  async addMessage(input: Omit<MessageDTO, 'id' | 'createdAt'>): Promise<MessageDTO> {
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await MessageModel.create(input);
      await ConversationModel.findByIdAndUpdate(input.conversationId, {
        $set: { lastMessage: input.text, lastMessageAt: now },
      });
      return mapDoc<MessageDTO>(doc);
    }
    const created: MessageDTO = {
      ...input,
      id: `msg-${crypto.randomBytes(3).toString('hex')}`,
      createdAt: now,
    };
    mem.messages.push(created);
    const conv = mem.conversations.find((c) => c.id === input.conversationId);
    if (conv) {
      conv.lastMessage = input.text;
      conv.lastMessageAt = now;
    }
    return created;
  },
};

// --- EMERGENCY CONTACTS ---
export const emergencyRepo = {
  async listByUser(userId: string): Promise<EmergencyContactDTO[]> {
    if (isMongoConnected()) {
      const docs = await EmergencyContactModel.find({ userId }).sort({ isPrimary: -1, createdAt: -1 });
      return docs.map((d) => mapDoc<EmergencyContactDTO>(d));
    }
    return mem.emergencyContacts
      .filter((e) => e.userId === userId)
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  },

  async create(input: Omit<EmergencyContactDTO, 'id' | 'createdAt'>): Promise<EmergencyContactDTO> {
    if (isMongoConnected()) {
      if (input.isPrimary) {
        await EmergencyContactModel.updateMany({ userId: input.userId }, { $set: { isPrimary: false } });
      }
      const doc = await EmergencyContactModel.create(input);
      return mapDoc<EmergencyContactDTO>(doc);
    }
    if (input.isPrimary) {
      for (const c of mem.emergencyContacts) {
        if (c.userId === input.userId) c.isPrimary = false;
      }
    }
    const created: EmergencyContactDTO = {
      ...input,
      id: `emg-${crypto.randomBytes(3).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    mem.emergencyContacts.unshift(created);
    return created;
  },

  async remove(id: string, userId: string): Promise<boolean> {
    if (isMongoConnected()) {
      const res = await EmergencyContactModel.findOneAndDelete({ _id: id, userId }).catch(() => null);
      return Boolean(res);
    }
    const idx = mem.emergencyContacts.findIndex((c) => c.id === id && c.userId === userId);
    if (idx === -1) return false;
    mem.emergencyContacts.splice(idx, 1);
    return true;
  },
};

// --- DISPUTES ---
export const disputeRepo = {
  async list(filter?: { reporterId?: string }): Promise<DisputeDTO[]> {
    let items: StoredDispute[];
    if (isMongoConnected()) {
      const query: Record<string, unknown> = { deletedAt: null };
      if (filter?.reporterId) query.reporterId = filter.reporterId;
      const docs = await DisputeModel.find(query).sort({ createdAt: -1 });
      items = docs.map((d) => mapDoc<StoredDispute>(d));
    } else {
      items = mem.disputes.filter((d) => !d.deletedAt);
      if (filter?.reporterId) {
        items = items.filter((d) => d.reporterId === filter.reporterId);
      }
    }
    return items
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(sanitizeDispute);
  },

  async findById(id: string): Promise<DisputeDTO | null> {
    if (isMongoConnected()) {
      const doc = await DisputeModel.findOne({ _id: id, deletedAt: null }).catch(() => null);
      return doc ? sanitizeDispute(mapDoc<StoredDispute>(doc)) : null;
    }
    const found = mem.disputes.find((d) => d.id === id && !d.deletedAt);
    return found ? sanitizeDispute(found) : null;
  },

  async create(input: Omit<DisputeDTO, 'id' | 'createdAt'>): Promise<DisputeDTO> {
    if (isMongoConnected()) {
      const doc = await DisputeModel.create({ ...input, deletedAt: null });
      return sanitizeDispute(mapDoc<StoredDispute>(doc));
    }
    const created: StoredDispute = {
      ...input,
      id: `dsp-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      createdAt: new Date().toISOString(),
      deletedAt: null,
    };
    mem.disputes.unshift(created);
    return sanitizeDispute(created);
  },

  async update(id: string, patch: Partial<DisputeDTO>): Promise<DisputeDTO | null> {
    if (isMongoConnected()) {
      const doc = await DisputeModel.findOneAndUpdate(
        { _id: id, deletedAt: null },
        { $set: patch },
        { new: true }
      ).catch(() => null);
      return doc ? sanitizeDispute(mapDoc<StoredDispute>(doc)) : null;
    }
    const idx = mem.disputes.findIndex((d) => d.id === id && !d.deletedAt);
    if (idx === -1) return null;
    mem.disputes[idx] = { ...mem.disputes[idx], ...patch };
    return sanitizeDispute(mem.disputes[idx]);
  },

  async softDelete(id: string): Promise<boolean> {
    const deletedAt = new Date().toISOString();
    if (isMongoConnected()) {
      const res = await DisputeModel.findOneAndUpdate(
        { _id: id, deletedAt: null },
        { $set: { deletedAt, status: 'closed' } }
      ).catch(() => null);
      return Boolean(res);
    }
    const idx = mem.disputes.findIndex((d) => d.id === id && !d.deletedAt);
    if (idx === -1) return false;
    mem.disputes[idx].deletedAt = deletedAt;
    mem.disputes[idx].status = 'closed';
    return true;
  },
};

// --- ADS ---
export const adRepo = {
  async listActive(): Promise<AdDTO[]> {
    if (isMongoConnected()) {
      const docs = await AdModel.find({ active: true });
      return docs.map((d) => mapDoc<AdDTO>(d));
    }
    return mem.ads;
  },
};

// --- IN-APP NOTIFICATIONS ---
export const notificationRepo = {
  async listByUser(userId: string, limit = 30): Promise<NotificationDTO[]> {
    if (isMongoConnected()) {
      const docs = await NotificationModel.find({ userId }).sort({ createdAt: -1 }).limit(limit);
      return docs.map((d) => mapDoc<NotificationDTO>(d));
    }
    return mem.notifications
      .filter((n) => n.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  },

  async countUnread(userId: string): Promise<number> {
    if (isMongoConnected()) {
      return NotificationModel.countDocuments({ userId, read: false });
    }
    return mem.notifications.filter((n) => n.userId === userId && !n.read).length;
  },

  async create(input: Omit<NotificationDTO, 'id' | 'createdAt'>): Promise<NotificationDTO> {
    if (isMongoConnected()) {
      const doc = await NotificationModel.create(input);
      return mapDoc<NotificationDTO>(doc);
    }
    const created: NotificationDTO = {
      ...input,
      id: `ntf-${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    mem.notifications.unshift(created);
    return created;
  },

  async markRead(id: string, userId: string): Promise<NotificationDTO | null> {
    if (isMongoConnected()) {
      const doc = await NotificationModel.findOneAndUpdate(
        { _id: id, userId },
        { $set: { read: true } },
        { new: true }
      ).catch(() => null);
      return doc ? mapDoc<NotificationDTO>(doc) : null;
    }
    const target = mem.notifications.find((n) => n.id === id && n.userId === userId);
    if (!target) return null;
    target.read = true;
    return target;
  },

  async markAllRead(userId: string): Promise<void> {
    if (isMongoConnected()) {
      await NotificationModel.updateMany({ userId, read: false }, { $set: { read: true } });
      return;
    }
    for (const n of mem.notifications) {
      if (n.userId === userId) n.read = true;
    }
  },
};

// --- ADMIN AUDIT LOGS ---
export const auditLogRepo = {
  async list(limit = 100): Promise<AdminAuditLogDTO[]> {
    if (isMongoConnected()) {
      const docs = await AdminAuditLogModel.find().sort({ createdAt: -1 }).limit(limit);
      return docs.map((d) => mapDoc<AdminAuditLogDTO>(d));
    }
    return [...mem.auditLogs]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  },

  async create(input: Omit<AdminAuditLogDTO, 'id' | 'createdAt'>): Promise<AdminAuditLogDTO> {
    if (isMongoConnected()) {
      const doc = await AdminAuditLogModel.create(input);
      return mapDoc<AdminAuditLogDTO>(doc);
    }
    const created: AdminAuditLogDTO = {
      ...input,
      id: `aud-${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    mem.auditLogs.unshift(created);
    return created;
  },
};

