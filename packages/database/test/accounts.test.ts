import { randomBytes, randomUUID } from 'node:crypto';
import type { WorkspaceRole } from '@tracefold/contracts';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, describe, expect, it } from 'vitest';
import {
  apiKeys,
  auditEvents,
  createDatabase,
  customRoles,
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

describe('API keys', () => {
  const useKey = async (database: typeof app, hash: Buffer) =>
    (await database.execute(sql`select * from use_api_key(${hash})`)).rows;

  async function createKey(expiresAt = later()) {
    const [boss, user] = [await createUser(), await createUser()];
    const workspaceId = await createOrganization([
      [boss, 'owner'],
      [user, 'developer'],
    ]);
    const tokenHash = randomBytes(32);
    const values = { name: 'Key', access: 'write' as const, tokenHash, hint: 'abcd', expiresAt };
    await withWorkspace(app, workspaceId, (tx) =>
      tx.insert(apiKeys).values({ workspaceId, userId: user, ...values }),
    );
    return { workspaceId, user, tokenHash };
  }

  it('are visible only in their workspace, or to whoever holds one', async () => {
    const [mine, theirs] = [await createKey(), await createKey()];
    const visible = await withWorkspace(app, mine.workspaceId, (tx) => tx.select().from(apiKeys));
    expect(visible.map(({ userId }) => userId)).toEqual([mine.user]);
    expect(await app.select().from(apiKeys)).toEqual([]);
    expect(await useKey(app, theirs.tokenHash)).toEqual([
      {
        ...{ workspace_id: theirs.workspaceId, user_id: theirs.user },
        ...{ access: 'write', role: 'developer', custom_permissions: null },
      },
    ]);
    expect(await useKey(app, randomBytes(32))).toEqual([]);
  });

  it('cannot be used once expired, nor extended by the web role', async () => {
    const { workspaceId, tokenHash } = await createKey(new Date(Date.now() - 1_000));
    expect(await useKey(app, tokenHash)).toEqual([]);
    const extend = withWorkspace(app, workspaceId, (tx) =>
      tx.update(apiKeys).set({ expiresAt: later() }),
    );
    expect(await failure(extend)).toContain('permission denied');
  });

  it('belong to a member, and go when they leave', async () => {
    const { workspaceId, user, tokenHash } = await createKey();
    await leave(workspaceId, user);
    expect(await useKey(app, tokenHash)).toEqual([]);
    const stranger = withWorkspace(app, workspaceId, (tx) =>
      tx.insert(apiKeys).values({
        ...{ workspaceId, userId: user, name: 'Key', access: 'read' },
        ...{ tokenHash: randomBytes(32), hint: 'abcd', expiresAt: later() },
      }),
    );
    expect(await failure(stranger)).toContain('api_keys_member_fk');
  });

  it('are out of reach for the worker', async () => {
    const { tokenHash } = await createKey();
    expect(await failure(useKey(worker, tokenHash))).toContain('permission denied');
    expect(await failure(worker.select().from(apiKeys))).toContain('permission denied');
  });
});

describe('custom roles', () => {
  async function createRole(permissions: string[] = ['member:read']) {
    const user = await createUser();
    const workspaceId = await createOrganization([[user, 'owner']]);
    const id = randomUUID();
    const role = { id, workspaceId, name: 'Auditor', permissions: permissions as ['member:read'] };
    await withWorkspace(app, workspaceId, (tx) => tx.insert(customRoles).values(role));
    return { id, workspaceId, user };
  }

  it('stay in their workspace', async () => {
    const [mine, theirs] = [await createRole(), await createRole()];
    const visible = await withWorkspace(app, mine.workspaceId, (tx) =>
      tx.select().from(customRoles),
    );
    expect(visible.map(({ id }) => id)).toEqual([mine.id]);
    expect(await app.select().from(customRoles)).toEqual([]);

    const member = { userId: await createUser(), role: 'custom' as const };
    const borrow = withWorkspace(app, mine.workspaceId, (tx) =>
      tx
        .insert(workspaceMembers)
        .values({ ...member, workspaceId: mine.workspaceId, customRoleId: theirs.id }),
    );
    expect(await failure(borrow)).toContain('workspace_members_custom_role_fk');
  });

  it.each(['workspace:delete', 'role:manage'])(
    'are refused if they allow %s',
    async (permission) => {
      expect(await failure(createRole([permission]))).toContain('custom_roles_permissions_check');
    },
  );

  it('cannot be deleted while a member has one, unless the workspace goes too', async () => {
    const { id, workspaceId } = await createRole();
    const userId = await createUser();
    await withWorkspace(app, workspaceId, (tx) =>
      tx.insert(workspaceMembers).values({ workspaceId, userId, role: 'custom', customRoleId: id }),
    );
    const { rows } = await app.execute(
      sql`select role, custom_name, custom_permissions from workspaces_of(${userId})`,
    );
    expect(rows).toEqual([
      { role: 'custom', custom_name: 'Auditor', custom_permissions: ['member:read'] },
    ]);
    const remove = withWorkspace(app, workspaceId, (tx) => tx.delete(customRoles));
    expect(await failure(remove)).toContain('workspace_members_custom_role_fk');
    await withWorkspace(app, workspaceId, (tx) =>
      tx.delete(workspaces).where(eq(workspaces.id, workspaceId)),
    );
    expect(await owner.select().from(customRoles).where(eq(customRoles.id, id))).toEqual([]);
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
