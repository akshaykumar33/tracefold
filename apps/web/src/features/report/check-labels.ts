import type { VerificationCheck } from '@tracefold/contracts';

export const checkLabels: Record<VerificationCheck['check'], string> = {
  syntax: 'The result parses as Python',
  structure: 'Nothing changed apart from the edits listed',
  comments: 'Every comment is still there',
  types: 'Type checking',
  tests: 'Your tests',
  differential: 'Running both versions to compare results',
};
