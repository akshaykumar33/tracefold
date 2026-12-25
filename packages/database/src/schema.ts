import type {
  AnalysisReport,
  Declaration,
  JobError,
  JobStatus,
  LanguageId,
  RefactoringMode,
  RefactoringResult,
} from '@tracefold/contracts';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  customType,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
const moment = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => moment('created_at').notNull().defaultNow();

/** The tenant. Every customer-owned row points at one. */
export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').primaryKey(),
    kind: text('kind').$type<'guest' | 'personal' | 'organization'>().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check('workspaces_kind_check', sql`${table.kind} in ('guest', 'personal', 'organization')`),
  ],
);

const workspaceId = () =>
  uuid('workspace_id')
    .notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' });

/** Anonymous sessions. Only an HMAC of the cookie value is stored. */
export const guestSessions = pgTable(
  'guest_sessions',
  {
    tokenHash: bytea('token_hash').primaryKey(),
    workspaceId: workspaceId().unique(),
    createdAt: createdAt(),
    expiresAt: moment('expires_at').notNull(),
  },
  (table) => [index('guest_sessions_expires_at_idx').on(table.expiresAt)],
);

/**
 * Encrypted code: what was submitted, and refactored output derived from it.
 * Erasing a row clears the ciphertext and keeps a tombstone recording why.
 */
export const sourceArtifacts = pgTable(
  'source_artifacts',
  {
    id: uuid('id').primaryKey(),
    workspaceId: workspaceId(),
    /** Set on refactored output, so that erasing the parent erases it too. */
    parentId: uuid('parent_id'),
    ciphertext: bytea('ciphertext'),
    nonce: bytea('nonce'),
    keyId: text('key_id').notNull(),
    createdAt: createdAt(),
    expiresAt: moment('expires_at').notNull(),
    erasedAt: moment('erased_at'),
    erasedReason: text('erased_reason').$type<'user' | 'expired'>(),
  },
  (table) => [
    unique('source_artifacts_workspace_id_id_key').on(table.workspaceId, table.id),
    foreignKey({
      name: 'source_artifacts_parent_fk',
      columns: [table.workspaceId, table.parentId],
      foreignColumns: [table.workspaceId as AnyPgColumn, table.id as AnyPgColumn],
    }).onDelete('cascade'),
    check(
      'source_artifacts_erased_check',
      sql`(${table.erasedAt} is null) = (${table.ciphertext} is not null)
        and (${table.ciphertext} is null) = (${table.nonce} is null)
        and (${table.erasedAt} is null) = (${table.erasedReason} is null)`,
    ),
    check('source_artifacts_reason_check', sql`${table.erasedReason} in ('user', 'expired')`),
    index('source_artifacts_parent_idx').on(table.workspaceId, table.parentId),
    index('source_artifacts_expiry_idx')
      .on(table.expiresAt)
      .where(sql`${table.erasedAt} is null`),
  ],
);

/**
 * The queue. `lease_token` is a fencing token: a worker may only write a
 * result while the row still carries the token it was given at claim time.
 */
export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').primaryKey(),
    workspaceId: workspaceId(),
    kind: text('kind').$type<'analysis' | 'refactoring'>().notNull(),
    status: text('status').$type<JobStatus>().notNull().default('QUEUED'),
    sourceArtifactId: uuid('source_artifact_id').notNull(),
    attempt: integer('attempt').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    leaseToken: uuid('lease_token'),
    leaseExpiresAt: moment('lease_expires_at'),
    availableAt: moment('available_at').notNull().defaultNow(),
    /** Work that has not finished by this time is pointless to start. */
    expiresAt: moment('expires_at').notNull(),
    error: text('error').$type<JobError>(),
    createdAt: createdAt(),
    startedAt: moment('started_at'),
    finishedAt: moment('finished_at'),
  },
  (table) => [
    unique('jobs_workspace_id_id_key').on(table.workspaceId, table.id),
    foreignKey({
      name: 'jobs_source_artifact_fk',
      columns: [table.workspaceId, table.sourceArtifactId],
      foreignColumns: [sourceArtifacts.workspaceId, sourceArtifacts.id],
    }).onDelete('cascade'),
    check('jobs_kind_check', sql`${table.kind} in ('analysis', 'refactoring')`),
    check(
      'jobs_status_check',
      sql`${table.status} in ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED')`,
    ),
    check(
      'jobs_lease_check',
      sql`(${table.status} = 'RUNNING') = (${table.leaseToken} is not null)
        and (${table.leaseToken} is null) = (${table.leaseExpiresAt} is null)`,
    ),
    check(
      'jobs_finished_check',
      sql`(${table.status} in ('QUEUED', 'RUNNING')) = (${table.finishedAt} is null)`,
    ),
    index('jobs_queue_idx')
      .on(table.availableAt)
      .where(sql`${table.status} = 'QUEUED'`),
    index('jobs_lease_idx')
      .on(table.leaseExpiresAt)
      .where(sql`${table.status} = 'RUNNING'`),
    index('jobs_source_artifact_idx').on(table.workspaceId, table.sourceArtifactId),
  ],
);

export const analyses = pgTable(
  'analyses',
  {
    id: uuid('id').primaryKey(),
    workspaceId: workspaceId(),
    jobId: uuid('job_id').notNull().unique(),
    sourceArtifactId: uuid('source_artifact_id').notNull(),
    language: text('language').$type<LanguageId>().notNull(),
    declaration: jsonb('declaration').$type<Declaration>().notNull(),
    /** Never contains source text; see `findingSchema` in the contracts. */
    report: jsonb('report').$type<AnalysisReport>(),
    createdAt: createdAt(),
  },
  (table) => [
    unique('analyses_workspace_id_id_key').on(table.workspaceId, table.id),
    foreignKey({
      name: 'analyses_job_fk',
      columns: [table.workspaceId, table.jobId],
      foreignColumns: [jobs.workspaceId, jobs.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'analyses_source_artifact_fk',
      columns: [table.workspaceId, table.sourceArtifactId],
      foreignColumns: [sourceArtifacts.workspaceId, sourceArtifacts.id],
    }).onDelete('cascade'),
    index('analyses_history_idx').on(table.workspaceId, table.createdAt.desc(), table.id),
  ],
);

export const refactorings = pgTable(
  'refactorings',
  {
    id: uuid('id').primaryKey(),
    workspaceId: workspaceId(),
    analysisId: uuid('analysis_id').notNull(),
    jobId: uuid('job_id').notNull().unique(),
    mode: text('mode').$type<RefactoringMode>().notNull(),
    result: jsonb('result').$type<RefactoringResult>(),
    outputArtifactId: uuid('output_artifact_id'),
    decision: text('decision')
      .$type<'pending' | 'accepted' | 'rejected'>()
      .notNull()
      .default('pending'),
    decidedAt: moment('decided_at'),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: 'refactorings_analysis_fk',
      columns: [table.workspaceId, table.analysisId],
      foreignColumns: [analyses.workspaceId, analyses.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'refactorings_job_fk',
      columns: [table.workspaceId, table.jobId],
      foreignColumns: [jobs.workspaceId, jobs.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'refactorings_output_artifact_fk',
      columns: [table.workspaceId, table.outputArtifactId],
      foreignColumns: [sourceArtifacts.workspaceId, sourceArtifacts.id],
    }),
    check(
      'refactorings_decision_check',
      sql`${table.decision} in ('pending', 'accepted', 'rejected')
        and (${table.decision} = 'pending') = (${table.decidedAt} is null)`,
    ),
    index('refactorings_analysis_idx').on(table.workspaceId, table.analysisId),
  ],
);

/** Remembers which resource a client-supplied key created. */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    workspaceId: workspaceId(),
    key: text('key').notNull(),
    /** Keyed hash of the request, so a reused key with a new body is refused. */
    requestHash: bytea('request_hash').notNull(),
    resourceId: uuid('resource_id').notNull(),
    createdAt: createdAt(),
    expiresAt: moment('expires_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.key] }),
    index('idempotency_keys_expires_at_idx').on(table.expiresAt),
  ],
);

/** Fixed-window counters. The subject is a keyed hash, never a raw address. */
export const rateLimits = pgTable(
  'rate_limits',
  {
    subject: bytea('subject').notNull(),
    windowStart: moment('window_start').notNull(),
    hits: integer('hits').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.subject, table.windowStart] }),
    index('rate_limits_window_idx').on(table.windowStart),
  ],
);
