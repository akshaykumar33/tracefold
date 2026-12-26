import { z } from 'zod';
import { languageIdSchema } from './languages';
import {
  analysisReportSchema,
  lineRangeSchema,
  refactoringModeSchema,
  refactoringResultSchema,
} from './report';
import { permissionSchema } from './workspaces';

export const MAX_SOURCE_BYTES = 100_000;
export const MAX_DECLARED_RANGES = 500;

const id = z.uuid();
const timestamp = z.iso.datetime();

export const jobStatusSchema = z.enum([
  'QUEUED',
  'RUNNING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'EXPIRED',
]);
export type JobStatus = z.infer<typeof jobStatusSchema>;

export const jobErrorSchema = z.enum([
  'timed_out',
  'analyzer_crashed',
  'internal_error',
  'source_unavailable',
]);
export type JobError = z.infer<typeof jobErrorSchema>;

export const isFinished = (status: JobStatus): boolean =>
  status !== 'QUEUED' && status !== 'RUNNING';

/** What the submitter says about authorship. `ranges` lists AI-assisted lines. */
export const declarationSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('unknown') }),
  z.object({ kind: z.literal('no_ai') }),
  z.object({
    kind: z.literal('ranges'),
    ranges: z.array(lineRangeSchema).min(1).max(MAX_DECLARED_RANGES),
  }),
]);
export type Declaration = z.infer<typeof declarationSchema>;

/** Counts lines the way an editor numbers them. */
export const countLines = (source: string): number => source.split(/\r\n|\r|\n/).length;

export const createAnalysisSchema = z
  .strictObject({
    language: languageIdSchema,
    source: z
      .string()
      .refine((text) => text.trim().length > 0, 'Source is empty.')
      .refine(
        (text) => new TextEncoder().encode(text).length <= MAX_SOURCE_BYTES,
        `Source is larger than ${MAX_SOURCE_BYTES} bytes.`,
      )
      .refine((text) => !text.includes('\0'), 'Source contains null bytes.'),
    declaration: declarationSchema.default({ kind: 'unknown' }),
  })
  .refine(
    ({ source, declaration }) =>
      declaration.kind !== 'ranges' ||
      Math.max(...declaration.ranges.map(({ end_line }) => end_line)) <= countLines(source),
    { path: ['declaration'], message: 'A declared line is past the end of the source.' },
  );
export type CreateAnalysis = z.input<typeof createAnalysisSchema>;

export const sourceStateSchema = z.object({
  status: z.enum(['available', 'deleted', 'expired']),
  expires_at: timestamp,
});

const jobFields = {
  id,
  status: jobStatusSchema,
  error: jobErrorSchema.nullable(),
  created_at: timestamp,
  finished_at: timestamp.nullable(),
};

export const analysisSchema = z.object({
  ...jobFields,
  language: languageIdSchema,
  declaration: declarationSchema,
  source: sourceStateSchema,
  report: analysisReportSchema.nullable(),
  /** What the caller may do here, so an interface can leave out the rest. */
  allowed_actions: z.array(permissionSchema),
});
export type Analysis = z.infer<typeof analysisSchema>;

/** One line of history. The full report is read separately. */
export const analysisSummarySchema = z.object({
  ...jobFields,
  language: languageIdSchema,
  source_status: sourceStateSchema.shape.status,
  total_lines: z.number().int().nullable(),
  findings: z.number().int().nullable(),
});
export type AnalysisSummary = z.infer<typeof analysisSummarySchema>;
export const analysisListSchema = z.object({
  data: z.array(analysisSummarySchema),
  next_cursor: id.nullable(),
});
export type AnalysisList = z.infer<typeof analysisListSchema>;

/** The cursor is the id of the last item already seen. */
export const pageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: id.optional(),
});
export type PageQuery = z.output<typeof pageQuerySchema>;

export const createRefactoringSchema = z.strictObject({ mode: refactoringModeSchema });
export type CreateRefactoring = z.infer<typeof createRefactoringSchema>;

export const decisionSchema = z.enum(['pending', 'accepted', 'rejected']);

export const refactoringSchema = z.object({
  ...jobFields,
  analysis_id: id,
  mode: refactoringModeSchema,
  decision: decisionSchema,
  result: refactoringResultSchema.nullable(),
  /** Null when nothing was proposed, or once the source has been erased. */
  output: z.string().nullable(),
});
export type Refactoring = z.infer<typeof refactoringSchema>;

export const decideRefactoringSchema = z.strictObject({
  decision: z.enum(['accepted', 'rejected']),
});

export const sourceSchema = z.object({ source: z.string() });

export const errorCodeSchema = z.enum([
  'invalid_request',
  'unsupported_language',
  'payload_too_large',
  'cross_origin_request',
  'sign_in_required',
  'invalid_api_key',
  'plan_limit_reached',
  'forbidden',
  'not_found',
  'source_unavailable',
  'conflict',
  'idempotency_key_reused',
  'refactoring_unsupported',
  'assistance_unavailable',
  'rate_limited',
  'service_unavailable',
  'internal_error',
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorResponseSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    request_id: z.string(),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
