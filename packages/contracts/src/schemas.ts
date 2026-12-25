import { z } from 'zod';
import { languages } from './languages';
import { analysisReportSchema, refactoringResultSchema } from './report';

/** Files the Python worker's tests read, keyed by name under `schema/`. */
export const generatedFiles: Record<string, unknown> = {
  'analysis-report.json': z.toJSONSchema(analysisReportSchema),
  'refactoring-result.json': z.toJSONSchema(refactoringResultSchema),
  'languages.json': languages,
};

export const serialize = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
