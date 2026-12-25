import { sql } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { database } from '@/server/database';
import { route } from '@/server/route';

/** The server can do useful work. A failure here should stop traffic. */
export const GET = route('GET /health/ready', async () => {
  await database().execute(sql`select 1`);
  return NextResponse.json({ status: 'ok' });
});
