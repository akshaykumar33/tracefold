import { randomBytes, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  analyses,
  createDatabase,
  guestSessions,
  idempotencyKeys,
  jobs,
  refactorings,
  sourceArtifacts,
  withWorkspace,
  workspaces,
} from '../src';
import { testDatabaseUrls } from '../src/testing';

const owner = createDatabase(testDatabaseUrls.owner, 2);
const app = createDatabase(testDatabaseUrls.app, 4);
const worker = createDatabase(testDatabaseUrls.worker, 2);
const later = () => new Date(Date.now() + 60_000);
const earlier = () => new Date(Date.now() - 60_000);

afterAll(async () => {
  await Promise.all([owner, app, worker].map((database) => database.$client.end()));
});

/** Drizzle wraps driver errors; the PostgreSQL message is on the cause. */
async function failure(work: Promise<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    return error instanceof Error ? String(error.cause ?? error) : String(error);
  }
  throw new Error('Expected the statement to be refused.');
}

async function seedWorkspace(expiresAt = later()) {
  const ids = {
    workspace: randomUUID(),
    artifact: randomUUID(),
    job: randomUUID(),
    analysis: randomUUID(),
    refactoring: randomUUID(),
  };
  const workspaceId = ids.workspace;
  await withWorkspace(app, workspaceId, async (tx) => {
    await tx.insert(workspaces).values({ id: workspaceId, kind: 'guest' });
    await tx.insert(guestSessions).values({ tokenHash: randomBytes(32), workspaceId, expiresAt });
    await tx.insert(sourceArtifacts).values({
      ...{ id: ids.artifact, workspaceId, keyId: 'test', expiresAt },
      ...{ ciphertext: randomBytes(32), nonce: randomBytes(12) },
    });
    const refactoringJob = randomUUID();
    await tx.insert(jobs).values([
      { id: ids.job, workspaceId, kind: 'analysis', sourceArtifactId: ids.artifact, expiresAt },
      ...[{ id: refactoringJob, workspaceId, kind: 'refactoring' as const }].map((job) => ({
        ...job,
        sourceArtifactId: ids.artifact,
        expiresAt,
      })),
    ]);
    await tx.insert(analyses).values({
      ...{ id: ids.analysis, workspaceId, jobId: ids.job, sourceArtifactId: ids.artifact },
      ...{ language: 'python', declaration: { kind: 'unknown' } },
    });
    await tx.insert(refactorings).values({
      ...{ id: ids.refactoring, workspaceId, analysisId: ids.analysis },
      ...{ jobId: refactoringJob, mode: 'minimal' },
    });
    await tx.insert(idempotencyKeys).values({
      ...{ workspaceId, key: 'key-1', requestHash: randomBytes(32) },
      ...{ resourceId: ids.analysis, expiresAt },
    });
  });
  return ids;
}

const statusOf = async (jobId: string) =>
  (await owner.select().from(jobs).where(eq(jobs.id, jobId)))[0]?.status;

const claim = (jobId: string, leaseExpiresAt = later()) =>
  worker
    .update(jobs)
    .set({ status: 'RUNNING', attempt: 1, leaseToken: randomUUID(), leaseExpiresAt })
    .where(eq(jobs.id, jobId));

const maintain = () => worker.execute(sql`select run_maintenance()`);

let mine: Awaited<ReturnType<typeof seedWorkspace>>;
let theirs: Awaited<ReturnType<typeof seedWorkspace>>;
beforeEach(async () => {
  [mine, theirs] = await Promise.all([seedWorkspace(), seedWorkspace()]);
});

describe('tenant isolation', () => {
  const tenantTables = { sourceArtifacts, jobs, analyses, refactorings, idempotencyKeys };

  it('covers every table that has a workspace_id column', async () => {
    const { rows } = await owner.execute<{ name: string }>(sql`
      select c.relname as name from pg_class c
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'workspace_id'
      where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace and not c.relrowsecurity`);
    // Sessions are looked up by token before the workspace is known.
    expect(rows.map((row) => row.name)).toEqual(['guest_sessions']);
  });

  it.each(Object.entries(tenantTables))('%s hides other workspaces', async (_name, table) => {
    const visible = await withWorkspace(app, mine.workspace, (tx) =>
      tx.select({ workspaceId: table.workspaceId }).from(table),
    );
    expect(visible.length).toBeGreaterThan(0);
    expect(new Set(visible.map((row) => row.workspaceId))).toEqual(new Set([mine.workspace]));
  });

  it.each(Object.entries(tenantTables))('%s is empty without a workspace', async (_name, table) => {
    expect(await app.select({ workspaceId: table.workspaceId }).from(table)).toEqual([]);
  });

  it('does not leak the scope into the next use of a pooled connection', async () => {
    const single = createDatabase(testDatabaseUrls.app, 1);
    await withWorkspace(single, mine.workspace, (tx) => tx.select().from(jobs));
    expect(await single.select().from(jobs)).toEqual([]);
    await single.$client.end();
  });

  it('refuses to insert into another workspace', async () => {
    const insert = withWorkspace(app, mine.workspace, (tx) =>
      tx.insert(jobs).values({
        ...{ id: randomUUID(), workspaceId: theirs.workspace, kind: 'analysis' },
        ...{ sourceArtifactId: theirs.artifact, expiresAt: later() },
      }),
    );
    expect(await failure(insert)).toContain('row-level security');
  });

  it("refuses to reference another workspace's source", async () => {
    const insert = withWorkspace(app, mine.workspace, (tx) =>
      tx.insert(jobs).values({
        ...{ id: randomUUID(), workspaceId: mine.workspace, kind: 'analysis' },
        ...{ sourceArtifactId: theirs.artifact, expiresAt: later() },
      }),
    );
    expect(await failure(insert)).toContain('jobs_source_artifact_fk');
  });

  it('lets the worker see the queue but no source until it selects a workspace', async () => {
    expect((await worker.select({ id: jobs.id }).from(jobs)).length).toBeGreaterThanOrEqual(4);
    expect(await worker.select().from(sourceArtifacts)).toEqual([]);
  });

  it('does not let the web role write a report', async () => {
    const forge = withWorkspace(app, mine.workspace, (tx) =>
      tx.execute(sql`update analyses set report = '{}'`),
    );
    expect(await failure(forge)).toContain('permission denied');
  });
});

describe('job state machine', () => {
  it('refuses to reopen a finished job', async () => {
    await claim(mine.job);
    const done = { finishedAt: new Date(), leaseToken: null, leaseExpiresAt: null };
    await worker
      .update(jobs)
      .set({ status: 'SUCCEEDED', ...done })
      .where(eq(jobs.id, mine.job));
    expect(await failure(claim(mine.job))).toContain('invalid job transition');
  });

  it('refuses to skip RUNNING', async () => {
    const skip = worker
      .update(jobs)
      .set({ status: 'SUCCEEDED', finishedAt: new Date() })
      .where(eq(jobs.id, mine.job));
    expect(await failure(skip)).toContain('invalid job transition QUEUED -> SUCCEEDED');
  });

  it('refuses a running job without a lease', async () => {
    const run = worker.update(jobs).set({ status: 'RUNNING' }).where(eq(jobs.id, mine.job));
    expect(await failure(run)).toContain('jobs_lease_check');
  });
});

describe('source erasure', () => {
  it('cannot be undone', async () => {
    const change = (values: object) =>
      withWorkspace(app, mine.workspace, (tx) =>
        tx.update(sourceArtifacts).set(values).where(eq(sourceArtifacts.id, mine.artifact)),
      );
    const erased = { erasedAt: new Date(), erasedReason: 'user' };
    await change({ ciphertext: null, nonce: null, ...erased });
    const restored = { ciphertext: randomBytes(32), nonce: randomBytes(12) };
    const restore = change({ ...restored, erasedAt: null, erasedReason: null });
    expect(await failure(restore)).toContain('can only be erased');
  });
});

describe('maintenance', () => {
  it('erases expired source and expires its unfinished jobs', async () => {
    await owner
      .update(sourceArtifacts)
      .set({ expiresAt: earlier() })
      .where(eq(sourceArtifacts.id, mine.artifact));
    await owner.update(jobs).set({ expiresAt: earlier() }).where(eq(jobs.id, mine.job));
    await maintain();
    const [artifact] = await owner
      .select()
      .from(sourceArtifacts)
      .where(eq(sourceArtifacts.id, mine.artifact));
    expect(artifact).toMatchObject({ ciphertext: null, nonce: null, erasedReason: 'expired' });
    expect(await statusOf(mine.job)).toBe('EXPIRED');
    expect(await statusOf(theirs.job)).toBe('QUEUED');
  });

  it('requeues a job whose worker disappeared, then gives up', async () => {
    await claim(mine.job, earlier());
    await maintain();
    expect(await statusOf(mine.job)).toBe('QUEUED');

    await claim(mine.job, earlier());
    await owner.update(jobs).set({ attempt: 3 }).where(eq(jobs.id, mine.job));
    await maintain();
    expect(await statusOf(mine.job)).toBe('FAILED');
  });

  it('removes everything belonging to an expired guest', async () => {
    const guest = await seedWorkspace();
    await owner
      .update(guestSessions)
      .set({ expiresAt: earlier() })
      .where(eq(guestSessions.workspaceId, guest.workspace));
    await maintain();
    const left = await owner.select().from(analyses).where(eq(analyses.id, guest.analysis));
    expect(left).toEqual([]);
    expect(await statusOf(mine.job)).toBe('QUEUED');
  });

  it('is not callable by the web role', async () => {
    expect(await failure(app.execute(sql`select run_maintenance()`))).toContain(
      'permission denied',
    );
  });
});
