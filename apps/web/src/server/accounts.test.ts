import {
  type AnalysisList,
  type AuditEventList,
  type Invitation,
  type Member,
  rolePermissions,
  type Workspace,
  type WorkspaceRole,
} from '@tracefold/contracts';
import { analyses, createDatabase, sessions, users } from '@tracefold/database';
import { testDatabaseUrls } from '@tracefold/database/testing';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as getAnalysis } from '@/app/api/v1/analyses/[id]/route';
import { DELETE as deleteSource, GET as getSource } from '@/app/api/v1/analyses/[id]/source/route';
import { GET as listAnalyses } from '@/app/api/v1/analyses/route';
import { POST as postAccept } from '@/app/api/v1/invitations/accept/route';
import { POST as postPreview } from '@/app/api/v1/invitations/preview/route';
import { GET as getEvents } from '@/app/api/v1/workspaces/[id]/audit-events/route';
import { DELETE as deleteInvitation } from '@/app/api/v1/workspaces/[id]/invitations/[invitationId]/route';
import { POST as postInvitation } from '@/app/api/v1/workspaces/[id]/invitations/route';
import {
  DELETE as deleteMember,
  PATCH as patchMember,
} from '@/app/api/v1/workspaces/[id]/members/[userId]/route';
import { GET as getMembers } from '@/app/api/v1/workspaces/[id]/members/route';
import {
  DELETE as deleteWorkspace,
  PATCH as patchWorkspace,
} from '@/app/api/v1/workspaces/[id]/route';
import { POST as postSelect } from '@/app/api/v1/workspaces/[id]/select/route';
import { POST as postWorkspace } from '@/app/api/v1/workspaces/route';
import { PASSWORD, Person } from '../../test/person';
import { totp } from '../../test/totp';
import { errorCode, Visitor } from '../../test/visitor';
import { database } from './database';

const owner = createDatabase(testDatabaseUrls.owner, 1);
let output: string[];
beforeEach(() => {
  output = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((line) => output.push(String(line)) > 0);
});
afterAll(async () => {
  await Promise.all([owner, database()].map((db) => db.$client.end()));
});

const body = async <T>(response: Response) => (await response.json()) as T;

async function createTeam(person: Person, name = 'Team'): Promise<Workspace> {
  const response = await person.call(postWorkspace, { method: 'POST', body: { name } });
  expect(response.status).toBe(201);
  return body<Workspace>(response);
}

const select = (person: Person, id: string) => person.call(postSelect, { method: 'POST', id });

const invite = (from: Person, workspace: Workspace, to: Person, role: WorkspaceRole) =>
  from.call(postInvitation, {
    method: 'POST',
    id: workspace.id,
    body: { email: to.email.toUpperCase(), role },
  });

const tokenFor = async (person: Person) => (await person.linkFrom('Join')).split('#')[1] ?? '';

const accept = (person: Person, token: string) =>
  person.call(postAccept, { method: 'POST', body: { token } });

async function join(from: Person, workspace: Workspace, role: WorkspaceRole): Promise<Person> {
  const person = await Person.signedIn();
  expect((await invite(from, workspace, person, role)).status).toBe(201);
  expect((await accept(person, await tokenFor(person))).status).toBe(200);
  await select(person, workspace.id);
  return person;
}

describe('signing up', () => {
  it('needs a confirmed address before signing in', async () => {
    const person = new Person();
    await person.signUp();
    expect((await person.signIn()).status).toBe(403);
    expect((await person.me()).user).toBeNull();
    await person.confirmEmail();
    expect((await person.me()).user?.email).toBe(person.email);
  });

  it('does not reveal that an address already has an account', async () => {
    const person = await Person.signedIn();
    const stranger = new Person();
    const [taken, free] = [await stranger.signUp(person.email), await stranger.signUp()];
    expect(taken.status).toBe(free.status);
    const shape = async (response: Response) => Object.keys(await body<object>(response)).sort();
    expect(await shape(taken)).toEqual(await shape(free));
    expect(await person.linkFrom('already have')).toContain('/sign-in');
  });

  it('keeps the work done before signing up', async () => {
    const person = new Person();
    const analysis = await person.submitted();
    await person.signUp();
    await person.confirmEmail();
    const history = await body<AnalysisList>(await person.call(listAnalyses));
    expect(history.data.map(({ id }) => id)).toEqual([analysis.id]);
    expect((await person.call(getSource, { id: analysis.id })).status).toBe(200);
  });

  it('creates one personal workspace even when first requests race', async () => {
    const person = await Person.signedIn();
    const answers = await Promise.all([person.me(), person.me(), person.me()]);
    const ids = answers.flatMap(({ workspaces }) => workspaces.map(({ id }) => id));
    expect(new Set(ids).size).toBe(1);
  });

  it('stores no address with the session and logs no email', async () => {
    const person = await Person.signedIn();
    const rows = await owner.select({ ip: sessions.ipAddress }).from(sessions);
    expect(rows.every(({ ip }) => !ip)).toBe(true);
    expect(output.join('')).not.toContain(person.email);
    expect(output.join('')).not.toContain('token');
  });
});

describe('signing in', () => {
  it('ends every other session when the password is reset', async () => {
    const person = await Person.signedIn();
    const thief = new Visitor();
    for (const [name, value] of person.cookies) thief.cookies.set(name, value);
    expect((await thief.call(listAnalyses)).status).toBe(200);

    await person.auth('/request-password-reset', { email: person.email });
    const token = (await person.linkFrom('Reset')).split('#')[1];
    const newPassword = 'another long password';
    expect((await person.auth('/reset-password', { token, newPassword })).status).toBe(200);
    expect((await person.me()).user).toBeNull();
    expect((await person.auth('/reset-password', { token, newPassword })).status).toBe(400);
    expect((await person.signIn(newPassword)).status).toBe(200);
  });

  it('refuses another site', async () => {
    const person = await Person.signedIn();
    const response = await person.auth('/sign-out', {}, { origin: 'https://evil.example' });
    expect(response.status).toBe(403);
    expect((await person.me()).user).not.toBeNull();
  });

  it('limits guesses from one address', async () => {
    const person = new Person();
    const statuses: number[] = [];
    // Three are allowed in each window, and these can span two of them.
    for (let i = 0; i < 7; i += 1) statuses.push((await person.signIn('wrong password')).status);
    expect(statuses).toContain(401);
    expect(statuses).toContain(429);
  });

  it('limits emails to one address, whoever asks', async () => {
    const { email } = new Person();
    const ask = () => new Person().auth('/request-password-reset', { email });
    const statuses: number[] = [];
    for (let i = 0; i < 7; i += 1) statuses.push((await ask()).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 200, 429]);
  });
});

describe('two-factor sign-in', () => {
  it('asks for a code, and a backup code works once', async () => {
    const person = await Person.signedIn();
    const enabled = await person.auth('/two-factor/enable', { password: PASSWORD });
    const { totpURI, backupCodes } = await body<{ totpURI: string; backupCodes: string[] }>(
      enabled,
    );
    expect((await person.me()).user?.two_factor_enabled).toBe(false);
    const code = totp(totpURI);
    expect((await person.auth('/two-factor/verify-totp', { code })).status).toBe(200);
    expect((await person.me()).user?.two_factor_enabled).toBe(true);

    const signIn = async (path: string, given: string | undefined) => {
      person.cookies.clear();
      expect(await (await person.signIn()).json()).toMatchObject({ twoFactorRedirect: true });
      expect((await person.me()).user).toBeNull();
      return (await person.auth(`/two-factor/${path}`, { code: given })).status;
    };
    expect(await signIn('verify-totp', '000000')).toBe(401);
    expect(await signIn('verify-totp', totp(totpURI))).toBe(200);
    person.address = '10.9.9.9';
    expect(await signIn('verify-backup-code', backupCodes[0])).toBe(200);
    expect(await signIn('verify-backup-code', backupCodes[0])).toBe(401);
  });
});

describe('deleting an account', () => {
  it('removes the person and everything in their personal workspace', async () => {
    const person = await Person.signedIn();
    const { id } = await person.submitted();
    expect((await person.auth('/delete-user', { password: 'wrong password' })).status).toBe(400);
    expect((await person.auth('/delete-user', { password: PASSWORD })).status).toBe(200);
    expect(await owner.select().from(analyses).where(eq(analyses.id, id))).toEqual([]);
    expect(await owner.select().from(users).where(eq(users.email, person.email))).toEqual([]);
  });

  it('is refused while someone is the only owner of a team', async () => {
    const person = await Person.signedIn();
    await createTeam(person, 'Orphans');
    const response = await person.auth('/delete-user', { password: PASSWORD });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ message: expect.stringContaining('Orphans') });
    expect((await person.me()).user).not.toBeNull();
  });
});

describe('workspaces', () => {
  it('keeps work in the selected workspace', async () => {
    const person = await Person.signedIn();
    const personal = await person.submitted();
    const team = await createTeam(person);
    await select(person, team.id);
    const shared = await person.submitted();
    const list = async () =>
      (await body<AnalysisList>(await person.call(listAnalyses))).data.map(({ id }) => id);
    expect(await list()).toEqual([shared.id]);
    // A link still opens, whichever workspace is selected.
    expect((await person.call(getAnalysis, { id: personal.id })).status).toBe(200);
  });

  it('pages through history without gaps or repeats', async () => {
    const person = await Person.signedIn();
    const ids: string[] = [];
    for (let i = 0; i < 3; i += 1) ids.unshift((await person.submitted()).id);
    const seen: string[] = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const path = `/api?limit=2${cursor && `&cursor=${cursor}`}`;
      const page: AnalysisList = await body(await person.call(listAnalyses, { path }));
      seen.push(...page.data.map(({ id }) => id));
      cursor = page.next_cursor;
    }
    expect(seen).toEqual(ids);
  });

  it('is invisible to people outside it', async () => {
    const team = await createTeam(await Person.signedIn());
    const outsider = await Person.signedIn();
    const attempts = await Promise.all([
      outsider.call(getMembers, { id: team.id }),
      outsider.call(getEvents, { id: team.id }),
      outsider.call(patchWorkspace, { method: 'PATCH', id: team.id, body: { name: 'Mine' } }),
      outsider.call(deleteWorkspace, { method: 'DELETE', id: team.id }),
      select(outsider, team.id),
    ]);
    expect(attempts.map(({ status }) => status)).toEqual([404, 404, 404, 404, 404]);
    expect((await new Visitor().call(getMembers, { id: team.id })).status).toBe(401);
  });

  it('ignores a forged workspace cookie', async () => {
    const boss = await Person.signedIn();
    const team = await createTeam(boss);
    await select(boss, team.id);
    await boss.submitted();
    const outsider = await Person.signedIn();
    outsider.cookies.set('tracefold-workspace', team.id);
    expect((await body<AnalysisList>(await outsider.call(listAnalyses))).data).toEqual([]);
  });

  it('cannot delete a personal workspace', async () => {
    const person = await Person.signedIn();
    const id = (await person.me()).active_workspace_id ?? '';
    const response = await person.call(deleteWorkspace, { method: 'DELETE', id });
    expect(await errorCode(response)).toBe('conflict');
  });
});

describe('roles', () => {
  it('limits what a viewer and a billing manager can reach', async () => {
    const boss = await Person.signedIn();
    const team = await createTeam(boss);
    await select(boss, team.id);
    const { id } = await boss.submitted();
    const viewer = await join(boss, team, 'viewer');
    const billing = await join(boss, team, 'billing_manager');

    expect((await viewer.call(getAnalysis, { id })).status).toBe(200);
    const refused = await Promise.all([
      viewer.call(getSource, { id }),
      viewer.call(deleteSource, { method: 'DELETE', id }),
      viewer.submit(),
      viewer.call(getEvents, { id: team.id }),
      billing.call(getAnalysis, { id }),
      billing.call(listAnalyses),
    ]);
    expect(refused.map(({ status }) => status)).toEqual([403, 403, 403, 403, 403, 403]);
  });

  it('applies a new role to sessions that are already open', async () => {
    const boss = await Person.signedIn();
    const team = await createTeam(boss);
    const developer = await join(boss, team, 'developer');
    expect((await developer.submit()).status).toBe(202);
    const params = { userId: await developer.id };
    const change = { method: 'PATCH', id: team.id, params, body: { role: 'viewer' } };
    expect((await boss.call(patchMember, change)).status).toBe(204);
    expect((await developer.submit()).status).toBe(403);
    await boss.call(deleteMember, { method: 'DELETE', id: team.id, params });
    expect((await developer.call(getMembers, { id: team.id })).status).toBe(404);
  });

  it('does not let an administrator take over', async () => {
    const boss = await Person.signedIn();
    const team = await createTeam(boss);
    const admin = await join(boss, team, 'admin');
    const change = async (userId: string, role: WorkspaceRole) =>
      admin.call(patchMember, {
        ...{ method: 'PATCH', id: team.id, params: { userId }, body: { role } },
      });
    expect((await change(await admin.id, 'owner')).status).toBe(403);
    expect((await change(await boss.id, 'viewer')).status).toBe(403);
    const params = { userId: await boss.id };
    const remove = await admin.call(deleteMember, { method: 'DELETE', id: team.id, params });
    expect(remove.status).toBe(403);
  });

  it('keeps the last owner', async () => {
    const boss = await Person.signedIn();
    const team = await createTeam(boss);
    const params = { userId: await boss.id };
    const leave = await boss.call(deleteMember, { method: 'DELETE', id: team.id, params });
    expect(await errorCode(leave)).toBe('conflict');
  });
});

describe('invitations', () => {
  it('works once, and only for the address it was sent to', async () => {
    const boss = await Person.signedIn();
    const team = await createTeam(boss);
    const [guest, stranger] = [await Person.signedIn(), await Person.signedIn()];
    await invite(boss, team, guest, 'reviewer');
    const token = await tokenFor(guest);
    const preview = await new Visitor().call(postPreview, { method: 'POST', body: { token } });
    expect(await preview.json()).toEqual({
      ...{ workspace_name: 'Team', email: guest.email, role: 'reviewer' },
      ...{ role_name: 'Reviewer', permissions: rolePermissions.reviewer },
    });
    expect((await accept(stranger, token)).status).toBe(403);
    expect((await accept(guest, token)).status).toBe(200);
    expect((await accept(guest, token)).status).toBe(404);
    const { data } = await body<{ data: Member[] }>(await boss.call(getMembers, { id: team.id }));
    expect(data.map(({ role }) => role)).toEqual(['owner', 'reviewer']);
  });

  it('stops working when withdrawn', async () => {
    const boss = await Person.signedIn();
    const team = await createTeam(boss);
    const guest = await Person.signedIn();
    const { id } = await body<Invitation>(await invite(boss, team, guest, 'viewer'));
    const params = { invitationId: id };
    const options = { method: 'DELETE', id: team.id, params };
    expect((await boss.call(deleteInvitation, options)).status).toBe(204);
    expect((await accept(guest, await tokenFor(guest))).status).toBe(404);
  });

  it('is refused for a personal workspace', async () => {
    const person = await Person.signedIn();
    const workspace = (await person.me()).workspaces[0] as Workspace;
    const response = await invite(person, workspace, new Person(), 'viewer');
    expect(await errorCode(response)).toBe('conflict');
  });
});

describe('audit log', () => {
  it('records who did what, and never source code', async () => {
    const boss = await Person.signedIn();
    const team = await createTeam(boss);
    const developer = await join(boss, team, 'developer');
    const { id } = await developer.submitted();
    await developer.call(deleteSource, { method: 'DELETE', id });
    await developer.call(deleteSource, { method: 'DELETE', id });
    const { data } = await body<AuditEventList>(await boss.call(getEvents, { id: team.id }));
    expect(data.map(({ action }) => action)).toEqual([
      ...['source.erased', 'member.joined', 'invitation.created', 'workspace.created'],
    ]);
    expect(data[0]).toMatchObject({ actor: 'Test person', details: { analysis_id: id } });
    expect(JSON.stringify(data)).not.toContain('canary');
  });
});
