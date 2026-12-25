import 'server-only';
import { rateLimits } from '@tracefold/database';
import { sql } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { keyedHash } from './crypto';
import { database } from './database';
import { env } from './env';
import { ApiError } from './errors';

const HOUR_MS = 3_600_000;

export function clientAddress(request: NextRequest): string {
  const header = env().CLIENT_IP_HEADER;
  // The nearest proxy appends the address it saw; earlier entries are claims.
  const reported = header && request.headers.get(header)?.split(',').at(-1)?.trim();
  return reported || 'unknown';
}

interface Limit {
  max: number;
  windowMs: number;
}

/**
 * Records one use, and returns the seconds to wait once the limit is passed.
 * It counts in one atomic statement, so parallel requests cannot slip past.
 */
export async function consume(subject: Buffer, { max, windowMs }: Limit): Promise<number | null> {
  const now = Date.now();
  const windowStart = new Date(now - (now % windowMs));
  const [window] = await database()
    .insert(rateLimits)
    .values({ subject, windowStart, hits: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.subject, rateLimits.windowStart],
      set: { hits: sql`${rateLimits.hits} + 1` },
    })
    .returning({ hits: rateLimits.hits });
  if ((window?.hits ?? 0) <= max) return null;
  return Math.ceil((windowStart.getTime() + windowMs - now) / 1000);
}

async function limitPerHour(subject: Buffer, max: number): Promise<void> {
  const retryAfterSeconds = await consume(subject, { max, windowMs: HOUR_MS });
  if (retryAfterSeconds === null) return;
  const minutes = Math.ceil(retryAfterSeconds / 60);
  throw new ApiError('rate_limited', `Hourly limit reached. Try again in ${minutes} min.`, {
    retryAfterSeconds,
  });
}

export const limitSubmissions = (request: NextRequest): Promise<void> =>
  limitPerHour(keyedHash('address', clientAddress(request)), env().SUBMISSIONS_PER_HOUR);

/** Nobody can use us to flood an inbox, from any number of addresses. */
export const limitEmailsTo = (email: string): Promise<void> =>
  limitPerHour(keyedHash('limit', `email\0${email.toLowerCase()}`), 6);

/** Slows guessing one account's password from many addresses. */
export const limitSignInsTo = (email: string): Promise<void> =>
  limitPerHour(keyedHash('limit', `sign-in\0${email.toLowerCase()}`), 60);
