import { randomUUID } from 'node:crypto';
import { currentPlan } from '@tracefold/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { auditEvents, createDatabase, subscriptions, workspaces } from '../src';
import { type PlanChange, setPlan } from '../src/plans';
import { testDatabaseUrls } from '../src/testing';
import { failure } from './failure';

const owner = createDatabase(testDatabaseUrls.owner, 2);
const app = createDatabase(testDatabaseUrls.app, 1);
afterAll(() => Promise.all([owner, app].map((database) => database.$client.end())));

async function createWorkspace(kind: 'guest' | 'organization') {
  const id = randomUUID();
  await owner.insert(workspaces).values({ id, kind, name: kind === 'guest' ? null : 'Team' });
  return id;
}

const change = (workspaceId: string, values: Partial<PlanChange> = {}): PlanChange => ({
  ...{ workspaceId, plan: 'team', seats: 3, endsAt: null },
  ...values,
});
const subscriptionOf = async (id: string) =>
  (await owner.select().from(subscriptions).where(eq(subscriptions.workspaceId, id)))[0];

it('sets, changes and removes a plan, and records each change', async () => {
  const id = await createWorkspace('organization');
  await setPlan(owner, change(id));
  await setPlan(owner, change(id, { seats: 5, endsAt: new Date('2100-01-01T00:00:00Z') }));
  expect(await subscriptionOf(id)).toMatchObject({ plan: 'team', seats: 5 });
  await setPlan(owner, change(id, { plan: null }));
  expect(await subscriptionOf(id)).toBeUndefined();

  const events = await owner
    .select({ details: auditEvents.details })
    .from(auditEvents)
    .where(eq(auditEvents.workspaceId, id))
    .orderBy(auditEvents.createdAt);
  expect(events.map(({ details }) => details.plan)).toEqual([
    'Team with 3 seats',
    'Team with 5 seats until 2099-12-31',
    'no paid plan',
  ]);
});

it('keeps the terms someone started with, until they change plan', async () => {
  const id = await createWorkspace('organization');
  await owner
    .insert(subscriptions)
    .values({ workspaceId: id, plan: 'team', planVersion: 0, seats: 3 });
  await setPlan(owner, change(id, { seats: 4 }));
  expect((await subscriptionOf(id))?.planVersion).toBe(0);
  await setPlan(owner, change(id, { plan: 'business', seats: 10 }));
  expect((await subscriptionOf(id))?.planVersion).toBe(currentPlan('business').version);
});

it('refuses a plan that does not fit, and changes nothing', async () => {
  const [organization, guest] = [
    await createWorkspace('organization'),
    await createWorkspace('guest'),
  ];
  const refused: [PlanChange, RegExp][] = [
    [change(randomUUID()), /no workspace/],
    [change(guest), /for organization workspaces/],
    [change(organization, { plan: 'pro', seats: 1 }), /for personal workspaces/],
    [change(organization, { seats: 2 }), /at least 3/],
    [change(organization, { seats: 3.5 }), /at least 3/],
    [change(organization, { seats: NaN }), /at least 3/],
    [change(organization, { endsAt: new Date(0) }), /in the future/],
  ];
  for (const [attempt, reason] of refused) {
    await expect(setPlan(owner, attempt)).rejects.toThrow(reason);
  }
  expect(await subscriptionOf(organization)).toBeUndefined();
});

it('cannot be done by the web server', async () => {
  const id = await createWorkspace('organization');
  expect(
    await failure(
      app.insert(subscriptions).values({ workspaceId: id, plan: 'team', planVersion: 1, seats: 3 }),
    ),
  ).toMatch(/permission denied/);
});
