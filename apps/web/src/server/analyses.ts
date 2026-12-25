import 'server-only';
import { randomUUID } from 'node:crypto';
import type {
  Analysis,
  AnalysisList,
  Declaration,
  LanguageId,
  PageQuery,
} from '@tracefold/contracts';
import {
  analyses,
  jobs,
  sourceArtifacts,
  type Transaction,
  withWorkspace,
} from '@tracefold/database';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { Access } from './access';
import { recordEvent } from './audit';
import { decryptSource, encryptSource } from './crypto';
import { database } from './database';
import { env } from './env';
import { ApiError, notFound } from './errors';
import { claimIdempotencyKey } from './idempotency';
import { insertGuest, type NewGuest } from './session';
import { reserveUsage } from './usage';

/** Queued work older than this is abandoned rather than run late. */
const JOB_LIFETIME_MS = 10 * 60_000;

const NOTHING_RUNNING = { leaseToken: null, leaseExpiresAt: null } as const;

type StoredAnalysis = Omit<Analysis, 'allowed_actions'>;
type Artifact = typeof sourceArtifacts.$inferSelect;
type Job = typeof jobs.$inferSelect;

export function sourceStatus(
  artifact: Pick<Artifact, 'erasedReason' | 'expiresAt'>,
): Analysis['source']['status'] {
  if (artifact.erasedReason === 'user') return 'deleted';
  // The sweep that erases expired rows is periodic; expiry itself is not.
  return artifact.erasedReason || artifact.expiresAt <= new Date() ? 'expired' : 'available';
}

export const jobFields = (job: Job) => ({
  status: job.status,
  error: job.error,
  finished_at: job.finishedAt?.toISOString() ?? null,
});

export function newJob(workspaceId: string, artifact: Pick<Artifact, 'id' | 'expiresAt'>) {
  const deadline = Math.min(Date.now() + JOB_LIFETIME_MS, artifact.expiresAt.getTime());
  return {
    id: randomUUID(),
    workspaceId,
    sourceArtifactId: artifact.id,
    expiresAt: new Date(deadline),
  };
}

export async function selectAnalysis(tx: Transaction, id: string) {
  const [row] = await tx
    .select({
      analysis: analyses,
      job: jobs,
      artifact: {
        id: sourceArtifacts.id,
        expiresAt: sourceArtifacts.expiresAt,
        erasedReason: sourceArtifacts.erasedReason,
      },
    })
    .from(analyses)
    .innerJoin(jobs, eq(jobs.id, analyses.jobId))
    .innerJoin(sourceArtifacts, eq(sourceArtifacts.id, analyses.sourceArtifactId))
    .where(eq(analyses.id, id));
  if (!row) throw notFound();
  return row;
}

async function readAnalysis(tx: Transaction, id: string): Promise<StoredAnalysis> {
  const { analysis, job, artifact } = await selectAnalysis(tx, id);
  return {
    id: analysis.id,
    ...jobFields(job),
    created_at: analysis.createdAt.toISOString(),
    language: analysis.language,
    declaration: analysis.declaration,
    source: { status: sourceStatus(artifact), expires_at: artifact.expiresAt.toISOString() },
    report: analysis.report,
  };
}

interface Submission {
  language: LanguageId;
  source: string;
  declaration: Declaration;
}

/**
 * Stores the source and queues its analysis in one transaction: PostgreSQL is
 * also the queue, so there is no moment when one exists without the other.
 */
export function createAnalysis(
  owner: string | NewGuest,
  submission: Submission,
  idempotencyKey: string | null,
): Promise<StoredAnalysis> {
  const guest = typeof owner === 'string' ? null : owner;
  const workspaceId = typeof owner === 'string' ? owner : owner.workspaceId;
  return withWorkspace(database(), workspaceId, async (tx) => {
    if (guest) await insertGuest(tx, guest);
    const id = randomUUID();
    const request = { key: idempotencyKey, fingerprint: `analysis\0${JSON.stringify(submission)}` };
    const existingId = await claimIdempotencyKey(tx, workspaceId, request, id);
    if (existingId !== id) return readAnalysis(tx, existingId);

    const artifact = {
      id: randomUUID(),
      expiresAt: new Date(Date.now() + env().SOURCE_TTL_MINUTES * 60_000),
    };
    const encrypted = encryptSource(submission.source, { workspaceId, artifactId: artifact.id });
    await tx.insert(sourceArtifacts).values({ ...artifact, ...encrypted, workspaceId });
    const job = newJob(workspaceId, artifact);
    const usagePeriodStart = await reserveUsage(tx, workspaceId, 'analysis');
    await tx.insert(jobs).values({ ...job, kind: 'analysis', usagePeriodStart });
    await tx.insert(analyses).values({
      id,
      workspaceId,
      jobId: job.id,
      sourceArtifactId: artifact.id,
      language: submission.language,
      declaration: submission.declaration,
    });
    return readAnalysis(tx, id);
  });
}

/** Newest first. Reads counts out of each report rather than the whole of it. */
export function listAnalyses(
  workspaceId: string,
  { limit, cursor }: PageQuery,
): Promise<AnalysisList> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const rows = await tx
      .select({
        id: analyses.id,
        language: analyses.language,
        createdAt: analyses.createdAt,
        totalLines: sql<number | null>`(${analyses.report}->'lines'->>'total')::int`,
        findings: sql<number | null>`(${analyses.report}->>'findings_total')::int`,
        job: jobs,
        artifact: {
          expiresAt: sourceArtifacts.expiresAt,
          erasedReason: sourceArtifacts.erasedReason,
        },
      })
      .from(analyses)
      .innerJoin(jobs, eq(jobs.id, analyses.jobId))
      .innerJoin(sourceArtifacts, eq(sourceArtifacts.id, analyses.sourceArtifactId))
      .where(
        and(
          eq(analyses.workspaceId, workspaceId),
          cursor
            ? sql`(${analyses.createdAt}, ${analyses.id}) <
                (select created_at, id from analyses where id = ${cursor})`
            : undefined,
        ),
      )
      .orderBy(desc(analyses.createdAt), desc(analyses.id))
      .limit(limit + 1);
    const data = rows.slice(0, limit).map((row) => ({
      id: row.id,
      ...jobFields(row.job),
      created_at: row.createdAt.toISOString(),
      language: row.language,
      source_status: sourceStatus(row.artifact),
      total_lines: row.totalLines,
      findings: row.findings,
    }));
    return { data, next_cursor: rows.length > limit ? (data.at(-1)?.id ?? null) : null };
  });
}

export const getAnalysis = (workspaceId: string, id: string): Promise<StoredAnalysis> =>
  withWorkspace(database(), workspaceId, (tx) => readAnalysis(tx, id));

export function cancelAnalysis(workspaceId: string, id: string): Promise<StoredAnalysis> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const { analysis } = await selectAnalysis(tx, id);
    const cancelled = await tx
      .update(jobs)
      .set({ status: 'CANCELLED', finishedAt: new Date(), ...NOTHING_RUNNING })
      .where(and(eq(jobs.id, analysis.jobId), inArray(jobs.status, ['QUEUED', 'RUNNING'])))
      .returning({ id: jobs.id });
    const result = await readAnalysis(tx, id);
    if (cancelled.length === 0 && result.status !== 'CANCELLED') {
      throw new ApiError('conflict', 'This analysis has already finished.');
    }
    return result;
  });
}

/** Decrypts stored code, or returns null once it has been erased or expired. */
export async function readArtifact(
  tx: Transaction,
  workspaceId: string,
  artifactId: string,
): Promise<string | null> {
  const [artifact] = await tx
    .select()
    .from(sourceArtifacts)
    .where(eq(sourceArtifacts.id, artifactId));
  if (!artifact?.nonce || !artifact.ciphertext || sourceStatus(artifact) !== 'available') {
    return null;
  }
  return decryptSource(artifact.nonce, artifact.ciphertext, { workspaceId, artifactId });
}

export const sourceUnavailable = () =>
  new ApiError('source_unavailable', 'The submitted source has been erased.');

export function getSource(workspaceId: string, id: string): Promise<string> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const { artifact } = await selectAnalysis(tx, id);
    const source = await readArtifact(tx, workspaceId, artifact.id);
    if (source === null) throw sourceUnavailable();
    return source;
  });
}

/**
 * Erases the source and everything derived from it. Safe to repeat.
 *
 * The order matters. Locking the source first stops new refactorings, which
 * need a share lock on it. Cancelling jobs then voids the lease of any worker
 * still running, or waits for one that is committing, and the final update is
 * a new statement, so it sees output that such a worker has just stored.
 */
export function eraseSource({ workspaceId, userId }: Access, id: string): Promise<void> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const { artifact } = await selectAnalysis(tx, id);
    await tx
      .select({ id: sourceArtifacts.id })
      .from(sourceArtifacts)
      .where(eq(sourceArtifacts.id, artifact.id))
      .for('no key update');
    const now = new Date();
    await tx
      .update(jobs)
      .set({ status: 'CANCELLED', finishedAt: now, ...NOTHING_RUNNING })
      .where(
        and(eq(jobs.sourceArtifactId, artifact.id), inArray(jobs.status, ['QUEUED', 'RUNNING'])),
      );
    const erased = await tx
      .update(sourceArtifacts)
      .set({ ciphertext: null, nonce: null, erasedAt: now, erasedReason: 'user' })
      .where(
        and(
          or(eq(sourceArtifacts.id, artifact.id), eq(sourceArtifacts.parentId, artifact.id)),
          sql`${sourceArtifacts.erasedAt} is null`,
        ),
      )
      .returning({ id: sourceArtifacts.id });
    if (userId && erased.length > 0) {
      const details = { analysis_id: id };
      await recordEvent(tx, { workspaceId, actorId: userId, action: 'source.erased', details });
    }
  });
}
