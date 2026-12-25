import { randomUUID } from 'node:crypto';
import { usageSchema, type Workspace } from '@tracefold/contracts';
import { createDatabase, subscriptions, workspaces } from '@tracefold/database';
import { testDatabaseUrls } from '@tracefold/database/testing';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';
import { POST as cancel } from '@/app/api/v1/analyses/[id]/cancel/route';
import { POST as submit } from '@/app/api/v1/analyses/route';
import { GET as getUsage } from '@/app/api/v1/usage/route';
import { POST as postInvitation } from '@/app/api/v1/workspaces/[id]/invitations/route';
import { POST as postSelect } from '@/app/api/v1/workspaces/[id]/select/route';
import { POST as postWorkspace } from '@/app/api/v1/workspaces/route';
import { Person } from '../../test/person';
import { Visitor } from '../../test/visitor';
import { database } from './database';

/** Only this role may write plans, so the tests cannot use the web server's. */
const owner = createDatabase(testDatabaseUrls.owner, 1);
afterAll(() => Promise.all([owner, database()].map((db) => db.$client.end())));

const body = () => ({
  language: 'python',
  source: `x = "${randomUUID()}"\n`,
  declaration: { kind: 'unknown' },
});
const send = (visitor: Visitor) => visitor.call(submit, { method: 'POST', body: body() });
const usage = async (visitor: Visitor) =>
  usageSchema.parse(await (await visitor.call(getUsage)).json());

it('never lets simultaneous requests pass the limit, and returns cancelled work', async () => {
  const visitor = new Visitor();
  expect((await usage(visitor)).analyses).toEqual({ used: 0, limit: 3 });
  const first = (await (await send(visitor)).json()) as { id: string };
  const replies = await Promise.all([1, 2, 3].map(() => send(visitor)));
  expect(replies.map(({ status }) => status).sort()).toEqual([202, 202, 402]);
  expect((await usage(visitor)).analyses.used).toBe(3);

  await visitor.call(cancel, { method: 'POST', body: {}, params: { id: first.id } });
  expect((await usage(visitor)).analyses.used).toBe(2);
  expect((await send(visitor)).status).toBe(202);
});

async function createTeam(person: Person): Promise<string> {
  const created = await person.call(postWorkspace, { method: 'POST', body: { name: 'Team' } });
  const { id } = (await created.json()) as Workspace;
  await person.call(postSelect, { method: 'POST', id });
  return id;
}

const invite = async (person: Person, id: string, email = `${randomUUID()}@example.test`) =>
  (await person.call(postInvitation, { method: 'POST', id, body: { email, role: 'viewer' } }))
    .status;

it('gives the last seat to one of two simultaneous invitations', async () => {
  const person = await Person.signedIn();
  const id = await createTeam(person);
  const email = `${randomUUID()}@example.test`;
  expect(await invite(person, id, email)).toBe(201);
  const statuses = await Promise.all([invite(person, id), invite(person, id)]);
  expect(statuses.sort()).toEqual([201, 402]);
  expect((await usage(person)).seats).toEqual({ used: 3, limit: 3 });
  // Asking the same person again needs no further seat.
  expect(await invite(person, id, email)).not.toBe(402);
});

it('stops work when a trial or plan has ended, and multiplies by seats while it runs', async () => {
  const person = await Person.signedIn();
  const id = await createTeam(person);
  expect((await usage(person)).plan.id).toBe('trial');

  const created = new Date(Date.now() - 15 * 86_400_000);
  await owner.update(workspaces).set({ createdAt: created }).where(eq(workspaces.id, id));
  expect((await usage(person)).plan.id).toBe('ended');
  expect((await send(person)).status).toBe(402);

  const endsAt = new Date(Date.now() + 60_000);
  const plan = { workspaceId: id, plan: 'team', planVersion: 1, seats: 4, endsAt } as const;
  await owner.insert(subscriptions).values(plan);
  expect((await send(person)).status).toBe(202);
  expect(await usage(person)).toMatchObject({
    plan: { id: 'team' },
    analyses: { used: 1, limit: 2_000 },
    seats: { used: 1, limit: 4 },
  });

  await owner
    .update(subscriptions)
    .set({ endsAt: new Date(Date.now() - 1) })
    .where(eq(subscriptions.workspaceId, id));
  expect((await usage(person)).plan.id).toBe('ended');
  expect((await send(person)).status).toBe(402);
});
