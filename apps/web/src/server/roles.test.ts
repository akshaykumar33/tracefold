import type {
  ChangeRole,
  CreatedApiKey,
  CustomRole,
  InvitationPreview,
  Workspace,
} from '@tracefold/contracts';
import { createDatabase, workspaceMembers } from '@tracefold/database';
import { testDatabaseUrls } from '@tracefold/database/testing';
import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import { GET as getSource } from '@/app/api/v1/analyses/[id]/source/route';
import { GET as getAnalysis } from '@/app/api/v1/analyses/[id]/route';
import { POST as postAccept } from '@/app/api/v1/invitations/accept/route';
import { POST as postPreview } from '@/app/api/v1/invitations/preview/route';
import { POST as postKey } from '@/app/api/v1/workspaces/[id]/api-keys/route';
import { POST as postInvitation } from '@/app/api/v1/workspaces/[id]/invitations/route';
import {
  DELETE as deleteMember,
  PATCH as patchMember,
} from '@/app/api/v1/workspaces/[id]/members/[userId]/route';
import {
  DELETE as deleteRole,
  PUT as putRole,
} from '@/app/api/v1/workspaces/[id]/roles/[roleId]/route';
import { GET as getRoles, POST as postRole } from '@/app/api/v1/workspaces/[id]/roles/route';
import { POST as postSelect } from '@/app/api/v1/workspaces/[id]/select/route';
import { POST as postWorkspace } from '@/app/api/v1/workspaces/route';
import { Person } from '../../test/person';
import { errorCode, Visitor } from '../../test/visitor';
import { database } from './database';

/** Adds members directly, to test roles and not invitations. */
const owner = createDatabase(testDatabaseUrls.owner, 1);
afterAll(() => Promise.all([owner, database()].map((db) => db.$client.end())));

let boss: Person;
let team: string;
beforeEach(async () => {
  vi.spyOn(process.stdout, 'write').mockReturnValue(true);
  boss = await Person.signedIn();
  const created = await boss.call(postWorkspace, { method: 'POST', body: { name: 'Team' } });
  team = ((await created.json()) as Workspace).id;
  await boss.call(postSelect, { method: 'POST', id: team });
});

const define = (permissions: string[], name = 'Special', by = boss) =>
  by.call(postRole, { method: 'POST', id: team, body: { name, permissions } });

async function defined(permissions: string[], name?: string): Promise<CustomRole> {
  const response = await define(permissions, name);
  expect(response.status).toBe(201);
  return (await response.json()) as CustomRole;
}

async function memberWith(role: 'admin' | 'viewer' | CustomRole): Promise<Person> {
  const person = await Person.signedIn();
  const held =
    typeof role === 'string' ? { role } : { role: 'custom' as const, customRoleId: role.id };
  await owner
    .insert(workspaceMembers)
    .values({ workspaceId: team, userId: await person.id, ...held });
  await person.call(postSelect, { method: 'POST', id: team });
  return person;
}

const save = (role: CustomRole, permissions: string[], by = boss) =>
  by.call(putRole, {
    ...{ method: 'PUT', id: team, params: { roleId: role.id } },
    body: { name: role.name, permissions },
  });

const change = async (by: Person, target: Person, role: ChangeRole) =>
  by.call(patchMember, {
    ...{ method: 'PATCH', id: team, params: { userId: await target.id }, body: role },
  });

const remove = (role: CustomRole) =>
  boss.call(deleteRole, { method: 'DELETE', id: team, params: { roleId: role.id } });

it('allows what the role says, and follows changes at once, also for API keys', async () => {
  const role = await defined(['analysis:create', 'api_key:create']);
  const person = await memberWith(role);
  const { id } = await person.submitted();
  expect((await person.call(getSource, { id })).status).toBe(403);
  const created = await person.call(postKey, {
    ...{ method: 'POST', id: team, body: { name: 'Script', access: 'write' } },
  });
  const { token } = (await created.json()) as CreatedApiKey;
  const withKey = () =>
    new Visitor().call(getSource, { id, headers: { authorization: `Bearer ${token}` } });
  expect((await withKey()).status).toBe(403);

  expect((await save(role, ['source:read'])).status).toBe(200);
  expect((await person.call(getSource, { id })).status).toBe(200);
  expect((await withKey()).status).toBe(200);
  expect((await person.submit()).status).toBe(403);
});

it('does not let managing members become a way to gain more', async () => {
  const manager = await memberWith(await defined(['member:manage', 'analysis:read'], 'Manager'));
  const strong = await defined(['member:manage', 'source:read'], 'Strong');
  const [admin, viewer] = [await memberWith('admin'), await memberWith('viewer')];
  const custom = { role: 'custom', custom_role_id: strong.id } as const;
  const invite = (body: object) =>
    manager.call(postInvitation, {
      ...{ method: 'POST', id: team, body: { email: 'friend@example.test', ...body } },
    });
  const refused = await Promise.all([
    change(manager, manager, { role: 'admin' }),
    change(manager, manager, custom),
    change(manager, viewer, { role: 'developer' }),
    change(manager, admin, { role: 'viewer' }),
    manager.call(deleteMember, {
      ...{ method: 'DELETE', id: team, params: { userId: await admin.id } },
    }),
    invite({ role: 'developer' }),
    invite(custom),
    define(['source:read'], 'Mine', manager),
    save(strong, [], manager),
  ]);
  expect(refused.map(({ status }) => status)).toEqual(Array(9).fill(403));
  expect((await change(manager, viewer, { role: 'billing_manager' })).status).toBe(204);
});

it('invites someone to a custom role', async () => {
  const role = await defined(['source:read'], 'Reader');
  const guest = await Person.signedIn();
  const invited = await boss.call(postInvitation, {
    ...{ method: 'POST', id: team },
    body: { email: guest.email, role: 'custom', custom_role_id: role.id },
  });
  expect(invited.status).toBe(201);
  expect(await errorCode(await remove(role))).toBe('conflict');

  const token = (await guest.linkFrom('Join')).split('#')[1] ?? '';
  const preview = await guest.call(postPreview, { method: 'POST', body: { token } });
  expect((await preview.json()) as InvitationPreview).toMatchObject({
    ...{ role: 'custom', role_name: 'Reader', permissions: role.permissions },
  });
  expect((await guest.call(postAccept, { method: 'POST', body: { token } })).status).toBe(200);
  const { workspaces } = await guest.me();
  expect(workspaces.find(({ id }) => id === team)).toMatchObject({
    ...{ role: 'custom', role_name: 'Reader', permissions: role.permissions },
  });

  expect(await errorCode(await remove(role))).toBe('conflict');
  expect((await change(boss, guest, { role: 'viewer' })).status).toBe(204);
  expect((await remove(role)).status).toBe(204);
});

it('keeps names unique, and roles inside their workspace', async () => {
  const role = await defined([], 'Auditor');
  expect(await errorCode(await define([], 'AUDITOR'))).toBe('conflict');
  expect((await define(['role:manage'], 'Boss')).status).toBe(400);
  const viewer = await memberWith('viewer');
  const list = await viewer.call(getRoles, { id: team });
  expect(await list.json()).toEqual({ data: [role] });

  const outsider = await Person.signedIn();
  expect((await outsider.call(getRoles, { id: team })).status).toBe(404);
  const personal = (await outsider.me()).active_workspace_id ?? '';
  const alone = await outsider.call(postRole, {
    ...{ method: 'POST', id: personal, body: { name: 'Solo', permissions: [] } },
  });
  expect(alone.status).toBe(409);
  const other = await outsider.call(postWorkspace, { method: 'POST', body: { name: 'Other' } });
  const { id } = (await other.json()) as Workspace;
  const steal = { method: 'PUT', id, params: { roleId: role.id } };
  const body = { name: 'Taken', permissions: [] };
  expect((await outsider.call(putRole, { ...steal, body })).status).toBe(404);
  expect((await viewer.call(getAnalysis, { id: role.id })).status).toBe(404);
});
