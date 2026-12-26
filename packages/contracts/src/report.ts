import { z } from 'zod';
import { languageIdSchema } from './languages';

const count = z.number().int().nonnegative();
const line = z.number().int().positive();
const ratio = z.number().min(0).max(1);

export const lineRangeSchema = z
  .object({ start_line: line, end_line: line })
  .refine((range) => range.end_line >= range.start_line, 'end_line must not precede start_line');
export type LineRange = z.infer<typeof lineRangeSchema>;

/**
 * Reports outlive the source they describe, so they must never quote it.
 * Findings carry a rule id, a location and numbers; there is no free-text field.
 */
export const findingSchema = z.object({
  rule: z.string().regex(/^[a-z][a-z0-9-]*$/),
  severity: z.enum(['info', 'warning']),
  start_line: line,
  end_line: line,
  values: z.record(z.string(), z.number()),
});
export type Finding = z.infer<typeof findingSchema>;

export const functionMetricsSchema = z.object({
  start_line: line,
  end_line: line,
  code_lines: count,
  cyclomatic: z.number().int().positive(),
  max_nesting: count,
  parameters: count,
});
export type FunctionMetrics = z.infer<typeof functionMetricsSchema>;

const structureSchema = z.object({
  functions: z.array(functionMetricsSchema),
  tokens: z.object({ total: count, distinct: count, entropy_bits: z.number().nonnegative() }),
  identifiers: z.object({
    distinct: count,
    mean_length: z.number().nonnegative(),
    /** One lowercase word: consistent with both snake_case and camelCase. */
    lower_case: count,
    snake_case: count,
    camel_case: count,
    pascal_case: count,
    upper_case: count,
    other: count,
  }),
  duplication: z.object({
    duplicated_lines: count,
    blocks: z.array(z.object({ first: lineRangeSchema, second: lineRangeSchema })),
  }),
});

/** Independent measurements. They are never merged into one percentage. */
export const detectionSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('model_unavailable'),
    reason: z.enum(['no_validated_model', 'disabled']),
  }),
  z.object({
    status: z.literal('insufficient_evidence'),
    model_version: z.string(),
    reason: z.enum(['too_short', 'out_of_distribution', 'low_confidence']),
  }),
  z.object({
    status: z.literal('scored'),
    model_version: z.string(),
    likelihood: ratio,
    confidence: ratio,
    flagged_segment_ratio: ratio,
  }),
]);

export const contributionSchema = z.object({
  /** Non-blank lines. Declared, not-declared and unknown always sum to this. */
  basis_lines: count,
  declared_ai_lines: count,
  declared_human_lines: count,
  unknown_lines: count,
  recorded: z.object({ status: z.literal('no_provenance_source') }),
});

export const analysisReportSchema = z.object({
  schema_version: z.literal(1),
  analyzer_version: z.string(),
  language: languageIdSchema,
  syntax: z.object({ status: z.enum(['valid', 'invalid']), error_lines: z.array(line) }),
  coverage: z.object({
    total_lines: count,
    evaluated_lines: count,
    unsupported_regions: z.array(lineRangeSchema),
  }),
  lines: z.object({ total: count, code: count, comment: count, blank: count }),
  detection: detectionSchema,
  contribution: contributionSchema,
  /** Null when the source could not be parsed. */
  structure: structureSchema.nullable(),
  /** May exceed `findings.length`, which is capped. */
  findings_total: count,
  findings: z.array(findingSchema),
});
export type AnalysisReport = z.infer<typeof analysisReportSchema>;

export const refactoringModeSchema = z.enum(['minimal', 'idiomatic', 'assisted']);
export type RefactoringMode = z.infer<typeof refactoringModeSchema>;

export const verificationCheckSchema = z.object({
  check: z.enum(['syntax', 'structure', 'comments', 'types', 'tests', 'differential']),
  status: z.enum(['passed', 'failed', 'not_run']),
});
export type VerificationCheck = z.infer<typeof verificationCheckSchema>;

export const transformationSchema = z.object({
  rule: z.string().regex(/^[a-z][a-z0-9-]*$/),
  safety: z.enum(['equivalent', 'needs_review']),
  /** Line in the submitted source. */
  line,
});
export type Transformation = z.infer<typeof transformationSchema>;

/** What a language model contributed. Only the `assisted` mode has this. */
export const assistanceSchema = z.object({
  status: z.enum([
    'applied',
    'nothing_to_add',
    /** It made suggestions that the checks could not confirm. */
    'withheld',
    /** It could not be reached, or gave no usable answer. */
    'unavailable',
  ]),
  model: z.string().nullable(),
});
export type Assistance = z.infer<typeof assistanceSchema>;

export const refactoringResultSchema = z.object({
  schema_version: z.literal(1),
  engine_version: z.string(),
  mode: refactoringModeSchema,
  outcome: z.enum(['proposed', 'no_changes', 'unparseable', 'rejected_by_verification']),
  assistance: assistanceSchema.optional(),
  transformations: z.array(transformationSchema),
  checks: z.array(verificationCheckSchema),
});
export type RefactoringResult = z.infer<typeof refactoringResultSchema>;
