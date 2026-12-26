import 'server-only';
import { randomUUID } from 'node:crypto';
import { languages, type Refactoring, type RefactoringMode } from '@tracefold/contracts';
import {
  jobs,
  refactorings,
  sourceArtifacts,
  type Transaction,
  withWorkspace,
} from '@tracefold/database';
import { and, eq } from 'drizzle-orm';
import {
  jobFields,
  newJob,
  readArtifact,
  selectAnalysis,
  sourceStatus,
  sourceUnavailable,
} from './analyses';
import { database } from './database';
import { env } from './env';
import { ApiError, notFound } from './errors';
import { claimIdempotencyKey } from './idempotency';
import { reserveUsage } from './usage';

async function readRefactoring(
  tx: Transaction,
  workspaceId: string,
  id: string,
): Promise<Refactoring> {
  const [row] = await tx
    .select()
    .from(refactorings)
    .innerJoin(jobs, eq(jobs.id, refactorings.jobId))
    .where(eq(refactorings.id, id));
  if (!row) throw notFound();
  const { refactorings: refactoring, jobs: job } = row;
  const { outputArtifactId } = refactoring;
  return {
    id: refactoring.id,
    ...jobFields(job),
    created_at: refactoring.createdAt.toISOString(),
    analysis_id: refactoring.analysisId,
    mode: refactoring.mode,
    decision: refactoring.decision,
    result: refactoring.result,
    output: outputArtifactId && (await readArtifact(tx, workspaceId, outputArtifactId)),
  };
}

export function createRefactoring(
  workspaceId: string,
  analysisId: string,
  mode: RefactoringMode,
  idempotencyKey: string | null,
): Promise<Refactoring> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const { analysis, artifact } = await selectAnalysis(tx, analysisId);
    const language = languages.find(({ id }) => id === analysis.language);
    if (!language?.refactoring) {
      const label = language?.label ?? analysis.language;
      throw new ApiError('refactoring_unsupported', `Refactoring ${label} is not supported yet.`);
    }
    if (mode === 'assisted' && !env().AI_ASSIST_PROVIDER) {
      throw new ApiError('assistance_unavailable', 'AI assistance is turned off on this server.');
    }
    const id = randomUUID();
    const request = {
      key: idempotencyKey,
      fingerprint: `refactoring\0${analysisId}\0${mode}`,
    };
    const existingId = await claimIdempotencyKey(tx, workspaceId, request, id);
    if (existingId !== id) return readRefactoring(tx, workspaceId, existingId);

    // Held until commit, so the source cannot be erased while this is queued.
    const [source] = await tx
      .select()
      .from(sourceArtifacts)
      .where(eq(sourceArtifacts.id, artifact.id))
      .for('share');
    if (!source || sourceStatus(source) !== 'available') throw sourceUnavailable();
    const job = newJob(workspaceId, source);
    const usagePeriodStart = await reserveUsage(tx, workspaceId, 'refactoring');
    await tx.insert(jobs).values({ ...job, kind: 'refactoring', usagePeriodStart });
    await tx.insert(refactorings).values({ id, workspaceId, analysisId, jobId: job.id, mode });
    return readRefactoring(tx, workspaceId, id);
  });
}

export const getRefactoring = (workspaceId: string, id: string): Promise<Refactoring> =>
  withWorkspace(database(), workspaceId, (tx) => readRefactoring(tx, workspaceId, id));

export function decideRefactoring(
  workspaceId: string,
  id: string,
  decision: 'accepted' | 'rejected',
): Promise<Refactoring> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const current = await readRefactoring(tx, workspaceId, id);
    if (current.decision === decision) return current;
    if (current.result?.outcome !== 'proposed') {
      throw new ApiError('conflict', 'There is no proposed change to decide on.');
    }
    const decided = await tx
      .update(refactorings)
      .set({ decision, decidedAt: new Date() })
      .where(and(eq(refactorings.id, id), eq(refactorings.decision, 'pending')))
      .returning({ id: refactorings.id });
    if (decided.length === 0) {
      throw new ApiError('conflict', 'This refactoring has already been decided.');
    }
    return { ...current, decision };
  });
}
