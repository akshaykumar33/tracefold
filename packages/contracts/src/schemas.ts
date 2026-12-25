import { z } from 'zod';
import { languages } from './languages';
import { analysisReportSchema, refactoringResultSchema } from './report';
import { findingRules, transformationRules } from './rules';

/** Files the Python worker's tests read, keyed by name under `schema/`. */
export const generatedFiles: Record<string, unknown> = {
  'analysis-report.json': z.toJSONSchema(analysisReportSchema),
  'refactoring-result.json': z.toJSONSchema(refactoringResultSchema),
  'languages.json': languages,
  'rules.json': {
    findings: Object.keys(findingRules),
    transformations: Object.fromEntries(
      Object.entries(transformationRules).map(([rule, { safety }]) => [rule, safety]),
    ),
  },
};

export const serialize = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
