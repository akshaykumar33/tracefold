import type { ApiKey, CreatedApiKey, Me, Workspace, WorkspaceRole } from '@tracefold/contracts';
import { apiKeys, createDatabase, workspaceMembers } from '@tracefold/database';
import { testDatabaseUrls } from '@tracefold/database/testing';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { GET as getAnalysis } from '@/app/api/v1/analyses/[id]/route';
import { DELETE as deleteSource, GET as getSource } from '@/app/api/v1/analyses/[id]/source/route';
import { GET as getMe } from '@/app/api/v1/me/route';
import { DELETE as deleteKey } from '@/app/api/v1/workspaces/[id]/api-keys/[keyId]/route';
import { GET as getKeys, POST as postKey } from '@/app/api/v1/workspaces/[id]/api-keys/route';
import { GET as getMembers } from '@/app/api/v1/workspaces/[id]/members/route';
import { POST as postWorkspace } from '@/app/api/v1/workspaces/route';
import { Person } from '../../test/person';
import { errorCode, type Endpoint, type Options, Visitor } from '../../test/visitor';
import { database } from './database';

/** Changes roles and dates directly, to test keys and not invitations. */
const owner = createDatabase(testDatabaseUrls.owner, 1);
let output: string[];
beforeEach(() => {
  output = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((line) => output.push(String(line)) > 0);
});
afterAll(() => Promise.all([owner, database()].map((db) => db.$client.end())));

let ana: Person;
let ben: Person;
let team: string;
beforeAll(async () => {
  [ana, ben] = await Promise.all([Person.signedIn(), Person.signedIn()]);
  const created = await ana.call(postWorkspace, { method: 'POST', body: { name: 'Team' } });
  team = ((await created.json()) as Workspace).id;
  await owner
    .insert(workspaceMembers)
    .values({ workspaceId: team, userId: await ben.id, role: 'developer' });
});

const create = (person: Person, body: object = {}, id = team) =>
  person.call(postKey, {
    ...{ method: 'POST', id },
    body: { name: 'Build server', access: 'write', ...body },
  });

async function keyOf(person: Person, body: object = {}): Promise<CreatedApiKey> {
  const response = await create(person, body);
  expect(response.status).toBe(201);
  return (await response.json()) as CreatedApiKey;
}

/** A program: no cookies, only the key. */
const withKey = (token: string, endpoint: Endpoint, options: Options = {}) =>
  new Visitor().call(endpoint, { ...options, headers: { authorization: `Bearer ${token}` } });
const submitWith = (token: string) =>
  new Visitor().submit({}, { authorization: `Bearer ${token}` });

const setBen = async (role: WorkspaceRole) =>
  owner
    .update(workspaceMembers)
    .set({ role })
    .where(and(eq(workspaceMembers.workspaceId, team), eq(workspaceMembers.userId, await ben.id)));

const revoke = (person: Person, keyId: string) =>
  person.call(deleteKey, { method: 'DELETE', id: team, params: { keyId } });

it('works in its own workspace only, until it is revoked', async () => {
  const { id, token } = await keyOf(ana);
  const submitted = await submitWith(token);
  expect(submitted.status).toBe(202);
  expect(submitted.headers.getSetCookie()).toEqual([]);
  const analysis = (await submitted.json()) as { id: string };
  expect((await withKey(token, getAnalysis, { id: analysis.id })).status).toBe(200);

  // Ana can open this one, but the key belongs to another workspace.
  const personal = await ana.submitted();
  expect((await withKey(token, getAnalysis, { id: personal.id })).status).toBe(404);

  expect((await revoke(ana, id)).status).toBe(204);
  const refused = await withKey(token, getAnalysis, { id: analysis.id });
  expect(refused.status).toBe(401);
  expect(await errorCode(refused)).toBe('invalid_api_key');
});

it('never manages people, keys or accounts, even for an owner', async () => {
  const { token } = await keyOf(ana);
  const attempts = await Promise.all([
    withKey(token, getMembers, { id: team }),
    withKey(token, getKeys, { id: team }),
    withKey(token, postKey, { method: 'POST', id: team, body: { name: 'More', access: 'write' } }),
    withKey(token, getMe),
  ]);
  expect(attempts.map(({ status }) => status)).toEqual([403, 403, 403, 403]);
});

it('limits a read key to reading', async () => {
  const [{ token }, writer] = [await keyOf(ana, { access: 'read' }), await keyOf(ana)];
  const { id } = (await (await submitWith(writer.token)).json()) as { id: string };
  expect((await withKey(token, getSource, { id })).status).toBe(200);
  expect((await submitWith(token)).status).toBe(403);
  expect((await withKey(token, deleteSource, { method: 'DELETE', id })).status).toBe(403);
});

it('loses access with its owner, and is deleted when they leave', async () => {
  const { id: keyId, token } = await keyOf(ben);
  await setBen('viewer');
  expect((await submitWith(token)).status).toBe(403);
  expect((await create(ben)).status).toBe(403);
  await setBen('developer');
  expect((await submitWith(token)).status).toBe(202);

  await owner
    .delete(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, team), eq(workspaceMembers.userId, await ben.id)));
  expect((await submitWith(token)).status).toBe(401);
  expect(await owner.select().from(apiKeys).where(eq(apiKeys.id, keyId))).toEqual([]);
  await owner
    .insert(workspaceMembers)
    .values({ workspaceId: team, userId: await ben.id, role: 'developer' });
  expect((await submitWith(token)).status).toBe(401);
});

it('shows members their own keys and administrators every key, without the secret', async () => {
  const [anas, bens] = [await keyOf(ana), await keyOf(ben)];
  const list = async (person: Person) =>
    ((await (await person.call(getKeys, { id: team })).json()) as { data: ApiKey[] }).data;
  expect((await list(ben)).map(({ id }) => id)).toEqual([bens.id]);
  const all = await list(ana);
  expect(all.map(({ id }) => id)).toEqual(expect.arrayContaining([anas.id, bens.id]));
  expect(JSON.stringify(all)).not.toContain(anas.token);
  expect((await revoke(ben, anas.id)).status).toBe(404);
  expect((await revoke(ana, bens.id)).status).toBe(204);
});

it('refuses expired, wrong and malformed keys without falling back to the cookie', async () => {
  const { id, token } = await keyOf(ana);
  await owner.update(apiKeys).set({ expiresAt: new Date() }).where(eq(apiKeys.id, id));
  const altered = token.slice(0, -4) + (token.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  for (const bad of [token, altered, 'nonsense', '']) {
    const response = await ana.submit({}, { authorization: `Bearer ${bad}` });
    expect(response.status).toBe(401);
  }
  // A password that a proxy asked for is not a key.
  const proxied = await ana.call(getMe, { headers: { authorization: 'Basic eDp5' } });
  expect(((await proxied.json()) as Me).user).not.toBeNull();
});

it('checks what it is asked to create, and stops at twenty keys', async () => {
  expect((await create(ben, { name: ' ' })).status).toBe(400);
  expect((await create(ben, { access: 'admin' })).status).toBe(400);
  expect((await create(ben, { expires_in_days: 9999 })).status).toBe(400);
  expect((await create(await Person.signedIn())).status).toBe(404);
  const attempts = await Promise.all(Array.from({ length: 21 }, () => create(ben)));
  expect(attempts.filter(({ status }) => status === 201).length).toBeLessThanOrEqual(20);
  expect(attempts.some(({ status }) => status === 409)).toBe(true);
  const stored = await owner
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.workspaceId, team), eq(apiKeys.userId, await ben.id)));
  expect(stored).toHaveLength(20);
});

it('keeps the key out of logs and the database', async () => {
  const { id, token } = await keyOf(ana);
  await submitWith(token);
  await submitWith(`${token}x`);
  const [row] = await owner.select().from(apiKeys).where(eq(apiKeys.id, id));
  expect(row?.lastUsedAt).not.toBeNull();
  const secret = token.slice(0, -4);
  expect(JSON.stringify(row)).not.toContain(secret);
  expect(output.join('')).not.toContain(secret);
});
