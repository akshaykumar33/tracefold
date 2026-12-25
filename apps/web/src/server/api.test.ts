import { randomUUID } from 'node:crypto';
import type {
  Analysis,
  AnalysisReport,
  ErrorResponse,
  Refactoring,
  RefactoringResult,
} from '@tracefold/contracts';
import { analysisSchema, refactoringSchema } from '@tracefold/contracts';
import {
  analyses,
  createDatabase,
  jobs,
  rateLimits,
  refactorings,
  sourceArtifacts,
  withWorkspace,
} from '@tracefold/database';
import { testDatabaseUrls } from '@tracefold/database/testing';
import { eq } from 'drizzle-orm';
import { NextRequest, type NextResponse } from 'next/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as readyCheck } from '@/app/api/health/ready/route';
import { POST as postCancel } from '@/app/api/v1/analyses/[id]/cancel/route';
import { POST as postRefactoring } from '@/app/api/v1/analyses/[id]/refactorings/route';
import { GET as getAnalysis } from '@/app/api/v1/analyses/[id]/route';
import { DELETE as deleteSource, GET as getSource } from '@/app/api/v1/analyses/[id]/source/route';
import { POST as postAnalysis } from '@/app/api/v1/analyses/route';
import { POST as postDecision } from '@/app/api/v1/refactorings/[id]/decision/route';
import { GET as getRefactoring } from '@/app/api/v1/refactorings/[id]/route';
import { encryptSource } from './crypto';
import { database } from './database';

const owner = createDatabase(testDatabaseUrls.owner, 2);
const worker = createDatabase(testDatabaseUrls.worker, 2);
const SOURCE = 'canary = 1\n';

type Endpoint = typeof postAnalysis;
interface Options {
  method?: string;
  body?: unknown;
  id?: string;
  headers?: Record<string, string>;
}

/** A visitor with their own cookie jar and network address. */
class Visitor {
  cookie = '';
  readonly address = randomUUID();

  async call(endpoint: Endpoint, { method = 'GET', body, id = '', headers }: Options = {}) {
    const request = new NextRequest('http://localhost:3100/api', {
      method,
      headers: {
        'x-client-ip': this.address,
        cookie: this.cookie,
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...headers,
      },
      ...(body !== undefined && { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
    const response = await endpoint(request, { params: Promise.resolve({ id }) });
    const cookie = response.headers.get('set-cookie');
    if (cookie) this.cookie = cookie.split(';')[0] ?? '';
    return response;
  }

  submit(extra: object = {}, headers?: Record<string, string>) {
    const body = { language: 'python', source: SOURCE, ...extra };
    return this.call(postAnalysis, { method: 'POST', body, ...(headers && { headers }) });
  }

  async submitted(extra: object = {}): Promise<Analysis> {
    const response = await this.submit(extra);
    expect(response.status).toBe(202);
    return analysisSchema.parse(await response.json());
  }

  async refactoring(analysisId: string): Promise<Refactoring> {
    const options = { method: 'POST', id: analysisId, body: { mode: 'minimal' } };
    const response = await this.call(postRefactoring, options);
    expect(response.status).toBe(202);
    return refactoringSchema.parse(await response.json());
  }
}

const errorCode = async (response: NextResponse) =>
  ((await response.json()) as ErrorResponse).error.code;

async function claim(jobId: string) {
  const [job] = await worker
    .update(jobs)
    .set({ status: 'RUNNING', leaseToken: randomUUID(), leaseExpiresAt: new Date() })
    .where(eq(jobs.id, jobId))
    .returning();
  if (!job) throw new Error('Job not found.');
  return job;
}

const finish = (jobId: string) =>
  worker
    .update(jobs)
    .set({ status: 'SUCCEEDED', finishedAt: new Date(), leaseToken: null, leaseExpiresAt: null })
    .where(eq(jobs.id, jobId));

/** Does what the Python worker does. The real one runs in the browser tests. */
async function completeRefactoring(refactoring: Refactoring, output: string) {
  const [row] = await owner.select().from(refactorings).where(eq(refactorings.id, refactoring.id));
  if (!row) throw new Error('Refactoring not found.');
  const job = await claim(row.jobId);
  const artifactId = randomUUID();
  const { workspaceId } = row;
  const result: RefactoringResult = {
    ...{ schema_version: 1, engine_version: 'test', mode: 'minimal', outcome: 'proposed' },
    ...{ transformations: [], checks: [] },
  };
  await withWorkspace(worker, workspaceId, async (tx) => {
    await tx.insert(sourceArtifacts).values({
      ...encryptSource(output, { workspaceId, artifactId }),
      ...{ id: artifactId, workspaceId, parentId: job.sourceArtifactId },
      expiresAt: new Date(Date.now() + 60_000),
    });
    await tx
      .update(refactorings)
      .set({ result, outputArtifactId: artifactId })
      .where(eq(refactorings.id, refactoring.id));
  });
  await finish(row.jobId);
}

async function storedArtifacts(analysisId: string) {
  const [analysis] = await owner.select().from(analyses).where(eq(analyses.id, analysisId));
  if (!analysis) throw new Error('Analysis not found.');
  return owner
    .select()
    .from(sourceArtifacts)
    .where(eq(sourceArtifacts.workspaceId, analysis.workspaceId));
}

let output: string[];
let visitor: Visitor;
beforeEach(() => {
  visitor = new Visitor();
  output = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((line) => output.push(String(line)) > 0);
});
afterAll(async () => {
  const all = [owner, worker, database()].map((db) => db.$client.end());
  await Promise.all(all);
});

describe('submitting an analysis', () => {
  it('queues the job and starts an anonymous session', async () => {
    const response = await visitor.submit();
    expect(response.status).toBe(202);
    const analysis = analysisSchema.parse(await response.json());
    expect(analysis).toMatchObject({ status: 'QUEUED', report: null, language: 'python' });
    expect(analysis.declaration).toEqual({ kind: 'unknown' });
    expect(response.headers.get('location')).toBe(`/api/v1/analyses/${analysis.id}`);
    expect(response.headers.get('set-cookie')).toMatch(/HttpOnly.*SameSite=lax/i);
  });

  it('stores the source encrypted', async () => {
    const [artifact] = await storedArtifacts((await visitor.submitted()).id);
    expect(artifact?.ciphertext?.length).toBe(SOURCE.length + 16);
    expect(artifact?.ciphertext?.includes('canary')).toBe(false);
  });

  it('keeps using the same session', async () => {
    const first = await visitor.submitted();
    const response = await visitor.submit();
    expect(response.headers.get('set-cookie')).toBeNull();
    expect((await visitor.call(getAnalysis, { id: first.id })).status).toBe(200);
  });

  it.each([
    ['unsupported_language', 422, { language: 'cobol' }],
    ['payload_too_large', 413, { source: 'x'.repeat(100_001) }],
    ['invalid_request', 400, { source: '   ' }],
    ['invalid_request', 400, { workspace_id: randomUUID() }],
    ['invalid_request', 400, { declaration: { kind: 'ranges', ranges: [] } }],
    [
      'invalid_request',
      400,
      { declaration: { kind: 'ranges', ranges: [{ start_line: 1, end_line: 900 }] } },
    ],
  ])('answers %s with %i', async (code, status, extra) => {
    const response = await visitor.submit(extra);
    expect(response.status).toBe(status);
    expect(await errorCode(response)).toBe(code);
  });

  it('rejects malformed JSON, other content types and oversized bodies', async () => {
    const post = (body: string, type = 'application/json') =>
      visitor.call(postAnalysis, { method: 'POST', body, headers: { 'content-type': type } });
    expect((await post('{')).status).toBe(400);
    expect((await post('{}', 'text/plain')).status).toBe(400);
    expect((await post(' '.repeat(700_000))).status).toBe(413);
  });

  it('refuses a request sent from another site', async () => {
    const response = await visitor.submit({}, { origin: 'https://evil.example' });
    expect(await errorCode(response)).toBe('cross_origin_request');
    expect((await visitor.submit({}, { origin: 'http://localhost:3100' })).status).toBe(202);
  });
});

describe('idempotency', () => {
  const headers = { 'idempotency-key': 'retry-0001' };

  it('returns the first result for a repeated key', async () => {
    await visitor.submitted();
    const responses = await Promise.all([
      visitor.submit({}, headers),
      visitor.submit({}, headers),
      visitor.submit({}, headers),
    ]);
    const ids = await Promise.all(
      responses.map(async (response) => ((await response.json()) as Analysis).id),
    );
    expect(new Set(ids).size).toBe(1);
  });

  it('refuses a key reused for a different request', async () => {
    await visitor.submitted();
    await visitor.submit({}, headers);
    const response = await visitor.submit({ source: 'other = 2' }, headers);
    expect(await errorCode(response)).toBe('idempotency_key_reused');
  });
});

describe('rate limiting', () => {
  it('stops at the limit even when requests arrive together', async () => {
    const responses = await Promise.all(Array.from({ length: 8 }, () => visitor.submit()));
    const accepted = responses.filter((response) => response.status === 202);
    const refused = responses.filter((response) => response.status === 429);
    expect([accepted.length, refused.length]).toEqual([5, 3]);
    expect(Number(refused[0]?.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('ignores addresses the client puts in front of the proxy header', async () => {
    const spoof = (n: number) => ({ 'x-client-ip': `10.0.0.${n}, ${visitor.address}` });
    for (let n = 0; n < 5; n++) await visitor.submit({}, spoof(n));
    expect((await visitor.submit({}, spoof(9))).status).toBe(429);
  });

  it('does not store the address itself', async () => {
    await visitor.submitted();
    const rows = await owner.select().from(rateLimits);
    expect(rows.every((row) => !row.subject.includes(visitor.address))).toBe(true);
  });
});

describe('access from another session', () => {
  it('looks exactly like something that does not exist', async () => {
    const analysis = await visitor.submitted();
    const refactoring = await visitor.refactoring(analysis.id);
    const stranger = new Visitor();
    await stranger.submitted();

    const attempts: [Endpoint, Options][] = [
      [getAnalysis, { id: analysis.id }],
      [getSource, { id: analysis.id }],
      [deleteSource, { id: analysis.id, method: 'DELETE' }],
      [postCancel, { id: analysis.id, method: 'POST' }],
      [postRefactoring, { id: analysis.id, method: 'POST', body: { mode: 'minimal' } }],
      [getRefactoring, { id: refactoring.id }],
      [postDecision, { id: refactoring.id, method: 'POST', body: { decision: 'accepted' } }],
    ];
    for (const intruder of [stranger, new Visitor()]) {
      for (const [endpoint, options] of attempts) {
        const response = await intruder.call(endpoint, options);
        expect(response.status).toBe(404);
        expect(await errorCode(response)).toBe('not_found');
      }
    }
    expect((await visitor.call(getSource, { id: analysis.id })).status).toBe(200);
  });

  it('treats a malformed id as not found', async () => {
    await visitor.submitted();
    expect((await visitor.call(getAnalysis, { id: "1' or '1'='1" })).status).toBe(404);
  });
});

describe('cancelling', () => {
  it('stops a queued analysis and can be repeated', async () => {
    const { id } = await visitor.submitted();
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await visitor.call(postCancel, { method: 'POST', id });
      expect(await response.json()).toMatchObject({ status: 'CANCELLED' });
    }
  });

  it('refuses once the analysis has finished', async () => {
    const { id } = await visitor.submitted();
    const [row] = await owner.select().from(analyses).where(eq(analyses.id, id));
    if (!row) throw new Error('Analysis not found.');
    await claim(row.jobId);
    await finish(row.jobId);
    expect(await errorCode(await visitor.call(postCancel, { method: 'POST', id }))).toBe(
      'conflict',
    );
  });
});

describe('erasing source', () => {
  it('removes the submission and the refactored copy, and can be repeated', async () => {
    const analysis = await visitor.submitted();
    const refactoring = await visitor.refactoring(analysis.id);
    await completeRefactoring(refactoring, 'canary = 2\n');
    const before = await visitor.call(getRefactoring, { id: refactoring.id });
    expect(await before.json()).toMatchObject({ output: 'canary = 2\n' });

    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await visitor.call(deleteSource, { method: 'DELETE', id: analysis.id });
      expect(response.status).toBe(204);
    }

    const artifacts = await storedArtifacts(analysis.id);
    expect(artifacts.map((artifact) => artifact.ciphertext)).toEqual([null, null]);
    expect((await visitor.call(getSource, { id: analysis.id })).status).toBe(410);
    const after = await visitor.call(getRefactoring, { id: refactoring.id });
    expect(await after.json()).toMatchObject({ output: null });
    const report = await visitor.call(getAnalysis, { id: analysis.id });
    expect(await report.json()).toMatchObject({ source: { status: 'deleted' } });
  });

  it('cancels work in progress and refuses new work', async () => {
    const analysis = await visitor.submitted();
    const refactoring = await visitor.refactoring(analysis.id);
    await visitor.call(deleteSource, { method: 'DELETE', id: analysis.id });

    const state = await visitor.call(getRefactoring, { id: refactoring.id });
    expect(await state.json()).toMatchObject({ status: 'CANCELLED' });
    const options = { method: 'POST', id: analysis.id, body: { mode: 'minimal' } };
    expect((await visitor.call(postRefactoring, options)).status).toBe(410);
  });

  it('never leaves a job queued when erasing races with a new refactoring', async () => {
    const { id } = await visitor.submitted();
    const [created] = await Promise.all([
      visitor.call(postRefactoring, { method: 'POST', id, body: { mode: 'minimal' } }),
      visitor.call(deleteSource, { method: 'DELETE', id }),
    ]);
    expect([202, 410]).toContain(created.status);
    const rows = await owner
      .select({ status: jobs.status })
      .from(jobs)
      .innerJoin(analyses, eq(analyses.sourceArtifactId, jobs.sourceArtifactId))
      .where(eq(analyses.id, id));
    expect(rows.every((row) => row.status === 'CANCELLED')).toBe(true);
  });

  it('stops serving expired source before the sweep erases it', async () => {
    const { id } = await visitor.submitted();
    const [artifact] = await storedArtifacts(id);
    await owner
      .update(sourceArtifacts)
      .set({ expiresAt: new Date() })
      .where(eq(sourceArtifacts.id, artifact?.id ?? ''));
    expect((await visitor.call(getSource, { id })).status).toBe(410);
    const response = await visitor.call(getAnalysis, { id });
    expect(await response.json()).toMatchObject({ source: { status: 'expired' } });
  });
});

describe('refactoring', () => {
  const decide = (id: string, decision: string) =>
    visitor.call(postDecision, { method: 'POST', id, body: { decision } });

  it('is refused for languages without an engine', async () => {
    const { id } = await visitor.submitted({ language: 'typescript' });
    const options = { method: 'POST', id, body: { mode: 'minimal' } };
    const response = await visitor.call(postRefactoring, options);
    expect(await errorCode(response)).toBe('refactoring_unsupported');
  });

  it('records one decision, which cannot be changed', async () => {
    const refactoring = await visitor.refactoring((await visitor.submitted()).id);
    expect(await errorCode(await decide(refactoring.id, 'accepted'))).toBe('conflict');
    await completeRefactoring(refactoring, 'canary = 2\n');
    expect((await decide(refactoring.id, 'accepted')).status).toBe(200);
    expect((await decide(refactoring.id, 'accepted')).status).toBe(200);
    expect(await errorCode(await decide(refactoring.id, 'rejected'))).toBe('conflict');
  });
});

describe('operations', () => {
  it('returns the stored report unchanged', async () => {
    const { id } = await visitor.submitted();
    const [row] = await owner.select().from(analyses).where(eq(analyses.id, id));
    const report = { schema_version: 1 } as AnalysisReport;
    await owner.update(analyses).set({ report }).where(eq(analyses.id, id));
    expect(row?.report).toBeNull();
    const response = await visitor.call(getAnalysis, { id });
    expect(await response.json()).toMatchObject({ report });
  });

  it('answers 503 during a database outage and logs no source', async () => {
    const execute = vi
      .spyOn(database().$client, 'connect')
      .mockRejectedValue(Object.assign(new Error('canary'), { code: 'ECONNREFUSED' }) as never);
    const query = vi
      .spyOn(database().$client, 'query')
      .mockRejectedValue(Object.assign(new Error('canary'), { code: 'ECONNREFUSED' }) as never);
    const response = await visitor.submit();
    expect(response.status).toBe(503);
    expect(response.headers.get('retry-after')).toBe('5');
    expect((await visitor.call(readyCheck)).status).toBe(503);
    execute.mockRestore();
    query.mockRestore();
    expect(output.join('')).toContain('ECONNREFUSED');
    expect(output.join('')).not.toContain('canary');
  });

  it('never logs source, cookies or addresses on the normal path', async () => {
    const analysis = await visitor.submitted();
    await visitor.call(getSource, { id: analysis.id });
    const logs = output.join('');
    expect(logs).toContain('"route":"POST /analyses"');
    for (const secret of ['canary', visitor.address, visitor.cookie.split('=')[1] ?? '?']) {
      expect(logs).not.toContain(secret);
    }
  });
});
