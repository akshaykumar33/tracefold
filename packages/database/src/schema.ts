import type {
  AnalysisReport,
  ApiKeyAccess,
  AuditAction,
  Declaration,
  GrantablePermission,
  JobError,
  JobStatus,
  LanguageId,
  Meter,
  PaidPlanId,
  RefactoringMode,
  RefactoringResult,
  WorkspaceRole,
} from '@tracefold/contracts';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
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
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
const moment = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => moment('created_at').notNull().defaultNow();
const updatedAt = () => moment('updated_at').notNull().defaultNow();
const generatedId = () => uuid('id').primaryKey().defaultRandom();

/**
 * People and how they sign in. Better Auth writes these five tables, so their
 * property names are its field names. They belong to a person, not a tenant.
 */
export const users = pgTable(
  'users',
  {
    id: generatedId(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [check('users_email_check', sql`${table.email} = lower(${table.email})`)],
);

const userId = () =>
  uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });

/** The cookie also carries a signature, so a copied token alone is useless. */
export const sessions = pgTable(
  'sessions',
  {
    id: generatedId(),
    userId: userId(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    expiresAt: moment('expires_at').notNull(),
  },
  (table) => [
    index('sessions_user_idx').on(table.userId),
    index('sessions_expires_at_idx').on(table.expiresAt),
  ],
);

/** One row per way to sign in. A password is stored as a scrypt hash. */
export const identities = pgTable(
  'identities',
  {
    id: generatedId(),
    userId: userId(),
    providerId: text('provider_id').notNull(),
    accountId: text('account_id').notNull(),
    password: text('password'),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: moment('access_token_expires_at'),
    refreshTokenExpiresAt: moment('refresh_token_expires_at'),
    scope: text('scope'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('identities_provider_account_key').on(table.providerId, table.accountId),
    index('identities_user_idx').on(table.userId),
  ],
);

/** Short-lived secrets for password resets and two-factor sign-in. */
export const verifications = pgTable(
  'verifications',
  {
    id: generatedId(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    expiresAt: moment('expires_at').notNull(),
  },
  (table) => [
    index('verifications_identifier_idx').on(table.identifier),
    index('verifications_expires_at_idx').on(table.expiresAt),
  ],
);

/** Secrets and backup codes are encrypted by Better Auth before they arrive. */
export const twoFactors = pgTable(
  'two_factors',
  {
    id: generatedId(),
    userId: userId(),
    secret: text('secret').notNull(),
    backupCodes: text('backup_codes').notNull(),
    verified: boolean('verified').default(true),
    failedVerificationCount: integer('failed_verification_count').default(0),
    lockedUntil: moment('locked_until'),
  },
  (table) => [index('two_factors_user_idx').on(table.userId)],
);

/** The tenant. Every customer-owned row points at one. */
export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').primaryKey(),
    kind: text('kind').$type<'guest' | 'personal' | 'organization'>().notNull(),
    name: text('name'),
    /** Set on a personal workspace, which is deleted with its user. */
    personalUserId: uuid('personal_user_id')
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (table) => [
    check('workspaces_kind_check', sql`${table.kind} in ('guest', 'personal', 'organization')`),
    check('workspaces_name_check', sql`(${table.kind} = 'guest') = (${table.name} is null)`),
    check(
      'workspaces_personal_check',
      sql`(${table.kind} = 'personal') = (${table.personalUserId} is not null)`,
    ),
  ],
);

const workspaceId = () =>
  uuid('workspace_id')
    .notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' });

/** Roles that a workspace defined itself. */
export const customRoles = pgTable(
  'custom_roles',
  {
    id: generatedId(),
    workspaceId: workspaceId(),
    name: text('name').notNull(),
    permissions: text('permissions').array().$type<GrantablePermission[]>().notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    unique('custom_roles_workspace_id_id_key').on(table.workspaceId, table.id),
    uniqueIndex('custom_roles_name_key').on(table.workspaceId, sql`lower(${table.name})`),
    check(
      'custom_roles_permissions_check',
      sql`not (${table.permissions} && array['workspace:delete', 'role:manage'])`,
    ),
  ],
);

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    workspaceId: workspaceId(),
    userId: userId(),
    role: text('role').$type<WorkspaceRole>().notNull(),
    customRoleId: uuid('custom_role_id'),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: 'workspace_members_custom_role_fk',
      columns: [table.workspaceId, table.customRoleId],
      foreignColumns: [customRoles.workspaceId, customRoles.id],
    }),
    index('workspace_members_custom_role_idx').on(table.workspaceId, table.customRoleId),
    check(
      'workspace_members_custom_role_check',
      sql`(${table.role} = 'custom') = (${table.customRoleId} is not null)`,
    ),
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    index('workspace_members_user_idx').on(table.userId),
    check(
      'workspace_members_role_check',
      sql`${table.role} in ('owner', 'admin', 'billing_manager', 'developer', 'reviewer', 'viewer', 'custom')`,
    ),
  ],
);

/** Pending until accepted. Only a hash of the emailed token is stored. */
export const invitations = pgTable(
  'invitations',
  {
    id: generatedId(),
    workspaceId: workspaceId(),
    email: text('email').notNull(),
    role: text('role').$type<Exclude<WorkspaceRole, 'owner'>>().notNull(),
    customRoleId: uuid('custom_role_id'),
    tokenHash: bytea('token_hash').notNull().unique(),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    expiresAt: moment('expires_at').notNull(),
    acceptedAt: moment('accepted_at'),
  },
  (table) => [
    uniqueIndex('invitations_pending_key')
      .on(table.workspaceId, table.email)
      .where(sql`${table.acceptedAt} is null`),
    foreignKey({
      name: 'invitations_custom_role_fk',
      columns: [table.workspaceId, table.customRoleId],
      foreignColumns: [customRoles.workspaceId, customRoles.id],
    }).onDelete('cascade'),
    index('invitations_custom_role_idx').on(table.workspaceId, table.customRoleId),
    check(
      'invitations_custom_role_check',
      sql`(${table.role} = 'custom') = (${table.customRoleId} is not null)`,
    ),
    index('invitations_expires_at_idx').on(table.expiresAt),
    index('invitations_invited_by_idx').on(table.invitedBy),
    check(
      'invitations_role_check',
      sql`${table.role} in ('admin', 'billing_manager', 'developer', 'reviewer', 'viewer', 'custom')`,
    ),
    check('invitations_email_check', sql`${table.email} = lower(${table.email})`),
  ],
);

/**
 * For programs. A key acts for the member who made it, and goes when they
 * leave. Only a hash is stored.
 */
export const apiKeys = pgTable(
  'api_keys',
  {
    id: generatedId(),
    workspaceId: workspaceId(),
    userId: userId(),
    name: text('name').notNull(),
    access: text('access').$type<ApiKeyAccess>().notNull(),
    tokenHash: bytea('token_hash').notNull().unique(),
    hint: text('hint').notNull(),
    createdAt: createdAt(),
    expiresAt: moment('expires_at').notNull(),
    lastUsedAt: moment('last_used_at'),
  },
  (table) => [
    index('api_keys_member_idx').on(table.workspaceId, table.userId),
    index('api_keys_user_idx').on(table.userId),
    foreignKey({
      name: 'api_keys_member_fk',
      columns: [table.workspaceId, table.userId],
      foreignColumns: [workspaceMembers.workspaceId, workspaceMembers.userId],
    }).onDelete('cascade'),
    check('api_keys_access_check', sql`${table.access} in ('read', 'write')`),
  ],
);

/** What happened in a workspace. The service roles can add rows, not change them. */
export const auditEvents = pgTable(
  'audit_events',
  {
    id: generatedId(),
    workspaceId: workspaceId(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').$type<AuditAction>().notNull(),
    /** Names and roles at the time. Never source code. */
    details: jsonb('details').$type<Record<string, string>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (table) => [
    index('audit_events_history_idx').on(
      table.workspaceId,
      table.createdAt.desc(),
      table.id.desc(),
    ),
    index('audit_events_actor_idx').on(table.actorId),
  ],
);

/** A paid plan. The web server can read these and never write them. */
export const subscriptions = pgTable(
  'subscriptions',
  {
    workspaceId: workspaceId().primaryKey(),
    plan: text('plan').$type<PaidPlanId>().notNull(),
    planVersion: integer('plan_version').notNull(),
    seats: integer('seats').notNull(),
    endsAt: moment('ends_at'),
    createdAt: createdAt(),
  },
  (table) => [check('subscriptions_seats_check', sql`${table.seats} > 0`)],
);

/** Work counted against a plan, one row for each workspace, meter and period. */
export const usageCounters = pgTable(
  'usage_counters',
  {
    workspaceId: workspaceId(),
    meter: text('meter').$type<Meter>().notNull(),
    periodStart: moment('period_start').notNull(),
    used: integer('used').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.meter, table.periodStart] }),
    check('usage_counters_meter_check', sql`${table.meter} in ('analysis', 'refactoring')`),
    check('usage_counters_used_check', sql`${table.used} >= 0`),
  ],
);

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
    kind: text('kind').$type<Meter>().notNull(),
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
    /** Which counter this job was counted in, to give it back if it fails. */
    usagePeriodStart: moment('usage_period_start'),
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
