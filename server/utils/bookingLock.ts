import mongoose from 'mongoose';
import { isMongoConnected } from '../config/db';
import { logger } from '../config/logger';

// Per-listing async queue lock prevents concurrent double-bookings atomically
const listingLocks = new Map<string, Promise<void>>();

export async function withListingBookingLock<T>(
  listingId: string,
  operation: (session?: mongoose.ClientSession) => Promise<T>
): Promise<T> {
  const previous = listingLocks.get(listingId) ?? Promise.resolve();
  let releaseLock!: () => void;
  const current = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });
  listingLocks.set(listingId, previous.then(() => current));

  await previous;
  try {
    if (isMongoConnected()) {
      // Attempt MongoDB multi-document transaction if connected to a replica set;
      // gracefully run inside our mutex if standalone mongod doesn't support transactions.
      const session = await mongoose.startSession();
      try {
        let result!: T;
        await session.withTransaction(async () => {
          result = await operation(session);
        });
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Transaction numbers are only allowed on a replica set')) {
          logger.debug('Standalone MongoDB detected; executing booking under application lock.');
          return await operation(undefined);
        }
        throw err;
      } finally {
        await session.endSession();
      }
    }
    return await operation(undefined);
  } finally {
    releaseLock();
    if (listingLocks.get(listingId) === current) {
      listingLocks.delete(listingId);
    }
  }
}
