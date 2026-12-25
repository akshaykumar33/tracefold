import { currentPlan, type PaidPlanId } from '@tracefold/contracts';
import { eq } from 'drizzle-orm';
import type { Database } from './client';
import { auditEvents, subscriptions, workspaces } from './schema';

export interface PlanChange {
  workspaceId: string;
  /** Null takes the paid plan away. */
  plan: PaidPlanId | null;
  seats: number;
  /** Null while it renews. */
  endsAt: Date | null;
}

/**
 * Sets what a workspace pays for, and returns the change in words. Needs the
 * owner role: the web server cannot write subscriptions. Lowering the seats
 * removes nobody, but nobody can join until enough people have left.
 */
export function setPlan(database: Database, change: PlanChange): Promise<string> {
  const { workspaceId, plan: id, seats, endsAt } = change;
  return database.transaction(async (tx) => {
    // The same lock as inviting someone, so seats cannot change halfway.
    const [workspace] = await tx
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .for('no key update');
    if (!workspace) throw new Error('There is no workspace with this id.');

    let description = 'no paid plan';
    if (id) {
      const [existing] = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.workspaceId, workspaceId));
      const plan = currentPlan(id);
      if (plan.for !== workspace.kind) {
        throw new Error(
          `${plan.name} is for ${plan.for} workspaces. This one is ${workspace.kind}.`,
        );
      }
      if (!Number.isInteger(seats) || seats < plan.minSeats) {
        throw new Error(`${plan.name} needs at least ${plan.minSeats} seats.`);
      }
      if (plan.for === 'personal' && seats !== 1) throw new Error(`${plan.name} has one seat.`);
      if (endsAt && !(endsAt > new Date())) throw new Error('The end must be in the future.');
      const values = {
        ...{ plan: id, seats, endsAt },
        // Whoever stays on a plan keeps the terms they started with.
        planVersion: existing?.plan === id ? existing.planVersion : plan.version,
      };
      await tx
        .insert(subscriptions)
        .values({ workspaceId, ...values })
        .onConflictDoUpdate({ target: subscriptions.workspaceId, set: values });
      const until = endsAt
        ? ` until ${new Date(endsAt.getTime() - 1).toISOString().slice(0, 10)}`
        : '';
      description = `${plan.name} with ${seats} ${seats === 1 ? 'seat' : 'seats'}${until}`;
    } else {
      await tx.delete(subscriptions).where(eq(subscriptions.workspaceId, workspaceId));
    }
    await tx
      .insert(auditEvents)
      .values({ workspaceId, action: 'plan.changed', details: { plan: description } });
    return description;
  });
}
