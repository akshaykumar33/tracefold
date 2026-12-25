import type { JobError } from '@tracefold/contracts';

export const jobErrors: Record<JobError, string> = {
  timed_out: 'It took longer than we allow. Submitting a smaller part of the file may work.',
  analyzer_crashed: 'The analyzer stopped unexpectedly, and trying again did not help.',
  internal_error: 'Something went wrong on our side. Submitting the code again may work.',
  source_unavailable: 'The source was erased or expired before the work started.',
};
