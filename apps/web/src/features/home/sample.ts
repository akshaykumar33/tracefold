import type { VerificationCheck } from '@tracefold/contracts';
import { EXAMPLE } from '../analyze/example';

/**
 * What the product returns for its own example, so the landing page shows
 * nothing that a visitor could not reproduce with "Load an example".
 */
const FIRST = 13;
const LAST = 24;

export const sampleLines = EXAMPLE.split('\n')
  .slice(FIRST - 1, LAST)
  .map((text, index) => ({ number: FIRST + index, text }));

/** The rules that matched in these lines. */
export const sampleFindings = [
  { line: 13, rule: 'mutable-default' },
  { line: 18, rule: 'bare-except' },
] as const;

export const sampleChecks: VerificationCheck[] = [
  { check: 'syntax', status: 'passed' },
  { check: 'structure', status: 'passed' },
  { check: 'comments', status: 'passed' },
  { check: 'types', status: 'not_run' },
  { check: 'tests', status: 'not_run' },
  { check: 'differential', status: 'not_run' },
];
