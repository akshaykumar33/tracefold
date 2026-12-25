import 'server-only';
import { randomBytes, randomUUID } from 'node:crypto';
import { guestSessions, type Transaction, workspaces } from '@tracefold/database';
import { and, eq, gt } from 'drizzle-orm';
import type { NextRequest, NextResponse } from 'next/server';
import { keyedHash } from './crypto';
import { database } from './database';
import { env } from './env';
import { notFound } from './errors';

const GUEST_SESSION_HOURS = 24;

const isSecure = () => env().APP_URL.startsWith('https://');
const cookieName = () => (isSecure() ? '__Host-tracefold' : 'tracefold');

/** The workspace this browser owns, if its session is still valid. */
export async function findWorkspace(request: NextRequest): Promise<string | null> {
  const token = request.cookies.get(cookieName())?.value;
  if (!token) return null;
  const [session] = await database()
    .select({ workspaceId: guestSessions.workspaceId })
    .from(guestSessions)
    .where(
      and(
        eq(guestSessions.tokenHash, keyedHash('session', token)),
        gt(guestSessions.expiresAt, new Date()),
      ),
    );
  return session?.workspaceId ?? null;
}

/** Without a session there is nothing to see, and nothing to reveal. */
export async function requireWorkspace(request: NextRequest): Promise<string> {
  const workspaceId = await findWorkspace(request);
  if (!workspaceId) throw notFound();
  return workspaceId;
}

export interface NewGuest {
  workspaceId: string;
  token: string;
  expiresAt: Date;
}

export const newGuest = (): NewGuest => ({
  workspaceId: randomUUID(),
  token: randomBytes(32).toString('base64url'),
  expiresAt: new Date(Date.now() + GUEST_SESSION_HOURS * 3_600_000),
});

export async function insertGuest(tx: Transaction, guest: NewGuest): Promise<void> {
  const { workspaceId, token, expiresAt } = guest;
  await tx.insert(workspaces).values({ id: workspaceId, kind: 'guest' });
  await tx
    .insert(guestSessions)
    .values({ tokenHash: keyedHash('session', token), workspaceId, expiresAt });
}

export function setSessionCookie(response: NextResponse, { token, expiresAt }: NewGuest): void {
  response.cookies.set(cookieName(), token, {
    httpOnly: true,
    secure: isSecure(),
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}
