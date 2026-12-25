import 'server-only';
import {
  type Entitlements,
  includedPlans,
  type Meter,
  resolveEntitlements,
  type Usage,
} from '@tracefold/contracts';
import {
  invitations,
  subscriptions,
  type Transaction,
  usageCounters,
  withWorkspace,
  workspaceMembers,
  workspaces,
} from '@tracefold/database';
import { and, count, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import { database } from './database';
import { ApiError } from './errors';

async function entitlementsOf(tx: Transaction, workspaceId: string): Promise<Entitlements> {
  const [row] = await tx
    .select()
    .from(workspaces)
    .leftJoin(subscriptions, eq(subscriptions.workspaceId, workspaces.id))
    .where(eq(workspaces.id, workspaceId));
  if (!row) throw new Error('The workspace is gone.');
  return resolveEntitlements(row.workspaces, row.subscriptions, new Date());
}

const words: Record<Meter, string> = { analysis: 'analyses', refactoring: 'refactorings' };

function limitReached({ plan, limits, period }: Entitlements, meter: Meter): ApiError {
  const used = `all ${limits[meter]} ${words[meter]}`;
  const { analyses, refactorings } = includedPlans.free;
  const reopens = period.end.toLocaleDateString('en', {
    ...{ day: 'numeric', month: 'long', timeZone: 'UTC' },
  });
  const message =
    plan.id === 'guest'
      ? `You have used ${used} for today. A free account has ${meter === 'analysis' ? analyses : refactorings} a month.`
      : plan.id === 'ended'
        ? 'The trial of this workspace has ended. Its reports stay, but new work needs a plan.'
        : `This workspace has used ${used} for this month. More are available from ${reopens}.`;
  return new ApiError('plan_limit_reached', message);
}

/**
 * Counts one piece of work, or refuses it. The limit is checked by the same
 * statement that counts, so simultaneous requests cannot both take the last
 * one. The database gives the work back if its job does not succeed.
 */
export async function reserveUsage(
  tx: Transaction,
  workspaceId: string,
  meter: Meter,
): Promise<Date> {
  const entitlements = await entitlementsOf(tx, workspaceId);
  const limit = entitlements.limits[meter];
  const periodStart = entitlements.period.start;
  if (limit === 0) throw limitReached(entitlements, meter);
  const counted = await tx
    .insert(usageCounters)
    .values({ workspaceId, meter, periodStart, used: 1 })
    .onConflictDoUpdate({
      target: [usageCounters.workspaceId, usageCounters.meter, usageCounters.periodStart],
      set: { used: sql`${usageCounters.used} + 1` },
      setWhere: sql`${usageCounters.used} < ${limit}`,
    })
    .returning({ used: usageCounters.used });
  if (counted.length === 0) throw limitReached(entitlements, meter);
  return periodStart;
}

/** Makes changes to who is in a workspace take turns. */
export async function lockWorkspace(tx: Transaction, workspaceId: string): Promise<void> {
  await tx
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for('no key update');
}

/** Members and pending invitations, leaving out one address. */
async function takenSeats(tx: Transaction, workspaceId: string, except = ''): Promise<number> {
  const [members] = await tx
    .select({ count: count() })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, workspaceId));
  const [invited] = await tx
    .select({ count: count() })
    .from(invitations)
    .where(
      and(
        eq(invitations.workspaceId, workspaceId),
        isNull(invitations.acceptedAt),
        gt(invitations.expiresAt, new Date()),
        ne(invitations.email, except),
      ),
    );
  return (members?.count ?? 0) + (invited?.count ?? 0);
}

/** Refuses when every seat is taken. Whoever has this address does not count. */
export async function requireSeat(
  tx: Transaction,
  workspaceId: string,
  email: string,
): Promise<void> {
  await lockWorkspace(tx, workspaceId);
  const { seats } = await entitlementsOf(tx, workspaceId);
  if ((await takenSeats(tx, workspaceId, email)) < seats) return;
  throw new ApiError(
    'plan_limit_reached',
    `All ${seats} seats of this workspace are taken by members and pending invitations.`,
  );
}

const describe = (
  { plan, limits, seats, period, trialEndsAt }: Entitlements,
  used: Record<Meter, number>,
  takenSeatCount: number,
): Usage => ({
  plan,
  trial_ends_at: trialEndsAt?.toISOString() ?? null,
  period: { start: period.start.toISOString(), end: period.end.toISOString() },
  analyses: { used: used.analysis, limit: limits.analysis },
  refactorings: { used: used.refactoring, limit: limits.refactoring },
  seats: { used: takenSeatCount, limit: seats },
});

/** For someone who has not submitted anything yet, and has no workspace. */
export function newVisitorUsage(): Usage {
  const now = new Date();
  const entitlements = resolveEntitlements({ kind: 'guest', createdAt: now }, null, now);
  return describe(entitlements, { analysis: 0, refactoring: 0 }, 1);
}

export function readUsage(workspaceId: string): Promise<Usage> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const entitlements = await entitlementsOf(tx, workspaceId);
    const rows = await tx
      .select()
      .from(usageCounters)
      .where(
        and(
          eq(usageCounters.workspaceId, workspaceId),
          eq(usageCounters.periodStart, entitlements.period.start),
        ),
      );
    const used = { analysis: 0, refactoring: 0 };
    for (const row of rows) used[row.meter] = row.used;
    // A visitor's workspace has no member rows, but one person uses it.
    return describe(entitlements, used, Math.max(1, await takenSeats(tx, workspaceId)));
  });
}
