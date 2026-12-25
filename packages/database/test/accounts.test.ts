import { randomBytes, randomUUID } from 'node:crypto';
import type { WorkspaceRole } from '@tracefold/contracts';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import {
  auditEvents,
  createDatabase,
  invitations,
  sessions,
  users,
  withWorkspace,
  workspaceMembers,
  workspaces,
} from '../src';
import { testDatabaseUrls } from '../src/testing';
import { failure } from './failure';

const owner = createDatabase(testDatabaseUrls.owner, 2);
const app = createDatabase(testDatabaseUrls.app, 4);
const worker = createDatabase(testDatabaseUrls.worker, 1);
const later = () => new Date(Date.now() + 60_000);

afterAll(async () => {
  await Promise.all([owner, app, worker].map((database) => database.$client.end()));
});

async function createUser(): Promise<string> {
  const id = randomUUID();
  await app.insert(users).values({ id, name: 'Test person', email: `${id}@example.test` });
  return id;
}

async function createOrganization(members: [userId: string, role: WorkspaceRole][]) {
  const id = randomUUID();
  await withWorkspace(app, id, async (tx) => {
    await tx.insert(workspaces).values({ id, kind: 'organization', name: 'Team' });
    await tx
      .insert(workspaceMembers)
      .values(members.map(([userId, role]) => ({ workspaceId: id, userId, role })));
    await tx.insert(auditEvents).values({ workspaceId: id, action: 'workspace.created' });
    await tx.insert(invitations).values({
      ...{ workspaceId: id, email: 'new@example.test', role: 'viewer' },
      ...{ tokenHash: randomBytes(32), expiresAt: later() },
    });
  });
  return id;
}

const leave = (workspaceId: string, userId: string) =>
  withWorkspace(app, workspaceId, (tx) =>
    tx.delete(workspaceMembers).where(eq(workspaceMembers.userId, userId)),
  );

const demote = (workspaceId: string, userId: string) =>
  withWorkspace(app, workspaceId, (tx) =>
    tx.update(workspaceMembers).set({ role: 'viewer' }).where(eq(workspaceMembers.userId, userId)),
  );

const ownersOf = async (workspaceId: string) =>
  owner
    .select()
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.role, 'owner')));

describe('account isolation', () => {
  it.each(Object.entries({ workspaceMembers, invitations, auditEvents }))(
    '%s hides other workspaces',
    async (_name, table) => {
      const [mine, theirs] = await Promise.all(
        [await createUser(), await createUser()].map((user) =>
          createOrganization([[user, 'owner']]),
        ),
      );
      const visible = await withWorkspace(app, mine as string, (tx) =>
        tx.select({ workspaceId: table.workspaceId }).from(table),
      );
      expect(visible).toEqual([{ workspaceId: mine }]);
      expect(theirs).not.toBe(mine);
      expect(await app.select({ workspaceId: table.workspaceId }).from(table)).toEqual([]);
    },
  );

  it('keeps the worker away from people and their sessions', async () => {
    expect(await failure(worker.select().from(users))).toContain('permission denied');
    expect(await failure(worker.select().from(sessions))).toContain('permission denied');
  });

  it('lists only the workspaces a person belongs to', async () => {
    const [one, two] = [await createUser(), await createUser()];
    const id = await createOrganization([[one, 'owner']]);
    await createOrganization([[two, 'owner']]);
    const { rows } = await app.execute(sql`select id, role from workspaces_of(${one})`);
    expect(rows).toEqual([{ id, role: 'owner' }]);
  });
});

describe('audit log', () => {
  it('cannot be changed or deleted by the web role', async () => {
    const id = await createOrganization([[await createUser(), 'owner']]);
    const change = withWorkspace(app, id, (tx) =>
      tx.update(auditEvents).set({ action: 'member.left' }),
    );
    expect(await failure(change)).toContain('permission denied');
    const erase = withWorkspace(app, id, (tx) => tx.delete(auditEvents));
    expect(await failure(erase)).toContain('permission denied');
  });

  it('outlives the account of the person who acted', async () => {
    const [boss, helper] = [await createUser(), await createUser()];
    const id = await createOrganization([
      [boss, 'owner'],
      [helper, 'admin'],
    ]);
    await withWorkspace(app, id, (tx) =>
      tx
        .insert(auditEvents)
        .values({ workspaceId: id, actorId: helper, action: 'workspace.renamed' }),
    );
    await app.delete(users).where(eq(users.id, helper));
    const [event] = await owner
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.workspaceId, id), eq(auditEvents.action, 'workspace.renamed')));
    expect(event).toMatchObject({ actorId: null });
  });
});

describe('ownership', () => {
  it('refuses to lose the last owner, however it happens', async () => {
    const user = await createUser();
    const id = await createOrganization([[user, 'owner']]);
    expect(await failure(leave(id, user))).toContain('must keep an owner');
    expect(await failure(demote(id, user))).toContain('must keep an owner');
    const deleteUser = app.delete(users).where(eq(users.id, user));
    expect(await failure(deleteUser)).toContain('must keep an owner');
  });

  it('keeps one owner when two leave at the same time', async () => {
    const [one, two] = [await createUser(), await createUser()];
    const id = await createOrganization([
      [one, 'owner'],
      [two, 'owner'],
    ]);
    const results = await Promise.allSettled([leave(id, one), demote(id, two)]);
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await ownersOf(id)).toHaveLength(1);
  });

  it('allows deleting the whole workspace', async () => {
    const id = await createOrganization([[await createUser(), 'owner']]);
    await withWorkspace(app, id, (tx) => tx.delete(workspaces).where(eq(workspaces.id, id)));
    expect(await ownersOf(id)).toEqual([]);
  });

  it('deletes a personal workspace together with its user', async () => {
    const user = await createUser();
    const id = randomUUID();
    await withWorkspace(app, id, async (tx) => {
      await tx
        .insert(workspaces)
        .values({ id, kind: 'personal', name: 'Personal', personalUserId: user });
      await tx.insert(workspaceMembers).values({ workspaceId: id, userId: user, role: 'owner' });
    });
    await app.delete(users).where(eq(users.id, user));
    expect(await owner.select().from(workspaces).where(eq(workspaces.id, id))).toEqual([]);
  });
});

describe('account maintenance', () => {
  it('removes expired sessions and unanswered invitations', async () => {
    const user = await createUser();
    const id = await createOrganization([[user, 'owner']]);
    const past = new Date(Date.now() - 60_000);
    await app.insert(sessions).values({ userId: user, token: randomUUID(), expiresAt: past });
    await owner.update(invitations).set({ expiresAt: past }).where(eq(invitations.workspaceId, id));
    await worker.execute(sql`select run_maintenance()`);
    expect(await app.select().from(sessions).where(eq(sessions.userId, user))).toEqual([]);
    const left = await owner.select().from(invitations).where(eq(invitations.workspaceId, id));
    expect(left).toEqual([]);
  });
});
