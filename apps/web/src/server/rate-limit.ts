import 'server-only';
import { rateLimits } from '@tracefold/database';
import { sql } from 'drizzle-orm';
import type { NextRequest } from 'next/server';
import { keyedHash } from './crypto';
import { database } from './database';
import { env } from './env';
import { ApiError } from './errors';

const HOUR_MS = 3_600_000;

function clientAddress(request: NextRequest): string {
  const header = env().CLIENT_IP_HEADER;
  // The nearest proxy appends the address it saw; earlier entries are claims.
  const reported = header && request.headers.get(header)?.split(',').at(-1)?.trim();
  return reported || 'unknown';
}

/** Counts in one atomic statement, so parallel requests cannot slip past. */
export async function limitSubmissions(request: NextRequest): Promise<void> {
  const now = Date.now();
  const windowStart = new Date(now - (now % HOUR_MS));
  const [window] = await database()
    .insert(rateLimits)
    .values({ subject: keyedHash('address', clientAddress(request)), windowStart, hits: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.subject, rateLimits.windowStart],
      set: { hits: sql`${rateLimits.hits} + 1` },
    })
    .returning({ hits: rateLimits.hits });
  if ((window?.hits ?? 0) > env().SUBMISSIONS_PER_HOUR) {
    const retryAfterSeconds = Math.ceil((windowStart.getTime() + HOUR_MS - now) / 1000);
    const minutes = Math.ceil(retryAfterSeconds / 60);
    throw new ApiError('rate_limited', `Hourly limit reached. Try again in ${minutes} min.`, {
      retryAfterSeconds,
    });
  }
}
