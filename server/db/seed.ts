import 'dotenv/config';
import { connectDatabase, disconnectDatabase, isMongoConnected } from '../config/db';
import { createSeedData } from './seedData';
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

async function upsertByKey<T extends Record<string, unknown>>(
  model: {
    updateOne: (
      filter: Record<string, unknown>,
      update: Record<string, unknown>,
      options: { upsert: boolean }
    ) => Promise<{ upsertedCount?: number }>;
  },
  items: T[],
  keyFn: (item: T) => Record<string, unknown>
): Promise<number> {
  let inserted = 0;
  for (const item of items) {
    const res = await model.updateOne(keyFn(item), { $setOnInsert: item }, { upsert: true });
    if (res.upsertedCount && res.upsertedCount > 0) inserted++;
  }
  return inserted;
}

async function runSeed(): Promise<void> {
  const shouldReset = process.argv.includes('--reset');

  await connectDatabase();

  if (!isMongoConnected()) {
    console.log(
      '[SEED] MONGODB_URI is not configured or unreachable. In development mode, MyRental automatically uses its deterministic in-memory seed store on server start.'
    );
    console.log(
      '[SEED] To seed a live MongoDB database, set MONGODB_URI in your .env file and re-run `npm run seed` (idempotent upsert) or `npm run seed -- --reset` (clean wipe & re-seed).'
    );
    process.exit(0);
  }

  if (shouldReset) {
    console.log('[SEED] --reset flag detected: clearing all collections before re-seeding...');
    await Promise.all([
      UserModel.deleteMany({}),
      ListingModel.deleteMany({}),
      BookingModel.deleteMany({}),
      PaymentModel.deleteMany({}),
      ReviewModel.deleteMany({}),
      ConversationModel.deleteMany({}),
      MessageModel.deleteMany({}),
      EmergencyContactModel.deleteMany({}),
      DisputeModel.deleteMany({}),
      AdModel.deleteMany({}),
      NotificationModel.deleteMany({}),
      AdminAuditLogModel.deleteMany({}),
    ]);
  }

  const data = createSeedData();

  // Idempotent upsert-on-insert using deterministic natural keys — safe to re-run without duplicates
  const summary = {
    users: await upsertByKey(UserModel as never, data.users as never[], (u: { email: string }) => ({
      email: u.email.toLowerCase(),
    })),
    listings: await upsertByKey(
      ListingModel as never,
      data.listings as never[],
      (l: { ownerId: string; title: string }) => ({ ownerId: l.ownerId, title: l.title })
    ),
    bookings: await upsertByKey(
      BookingModel as never,
      data.bookings as never[],
      (b: { listingId: string; renterId: string; startDate: string; endDate: string }) => ({
        listingId: b.listingId,
        renterId: b.renterId,
        startDate: b.startDate,
        endDate: b.endDate,
      })
    ),
    payments: await upsertByKey(
      PaymentModel as never,
      data.payments as never[],
      (p: { transactionRef: string }) => ({ transactionRef: p.transactionRef })
    ),
    reviews: await upsertByKey(
      ReviewModel as never,
      data.reviews as never[],
      (r: { bookingId: string }) => ({ bookingId: r.bookingId })
    ),
    conversations: await upsertByKey(
      ConversationModel as never,
      data.conversations as never[],
      (c: { listingId?: string; participantIds: string[] }) => ({
        listingId: c.listingId,
        participantIds: c.participantIds,
      })
    ),
    messages: await upsertByKey(
      MessageModel as never,
      data.messages as never[],
      (m: { conversationId: string; senderId: string; createdAt: string }) => ({
        conversationId: m.conversationId,
        senderId: m.senderId,
        createdAt: m.createdAt,
      })
    ),
    emergencyContacts: await upsertByKey(
      EmergencyContactModel as never,
      data.emergencyContacts as never[],
      (e: { userId: string; phone: string }) => ({ userId: e.userId, phone: e.phone })
    ),
    disputes: await upsertByKey(
      DisputeModel as never,
      data.disputes as never[],
      (d: { reporterId: string; subject: string }) => ({ reporterId: d.reporterId, subject: d.subject })
    ),
    ads: await upsertByKey(AdModel as never, data.ads as never[], (a: { title: string }) => ({
      title: a.title,
    })),
    notifications: await upsertByKey(
      NotificationModel as never,
      data.notifications as never[],
      (n: { userId: string; title: string; createdAt: string }) => ({
        userId: n.userId,
        title: n.title,
        createdAt: n.createdAt,
      })
    ),
    auditLogs: await upsertByKey(
      AdminAuditLogModel as never,
      data.auditLogs as never[],
      (a: { actorId: string; action: string; targetId: string; createdAt: string }) => ({
        actorId: a.actorId,
        action: a.action,
        targetId: a.targetId,
        createdAt: a.createdAt,
      })
    ),
  };

  console.log(
    `[SEED] ${shouldReset ? 'Reset and seeded' : 'Idempotent seed completed'} (newly inserted records):`,
    summary
  );

  await disconnectDatabase();
  process.exit(0);
}

runSeed().catch(async (err) => {
  console.error('[SEED] Failed to seed database:', err);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
