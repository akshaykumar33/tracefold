import 'server-only';
import type { ErrorCode } from '@tracefold/contracts';
import { DatabaseError } from '@tracefold/database';

const statuses: Record<ErrorCode, number> = {
  invalid_request: 400,
  sign_in_required: 401,
  invalid_api_key: 401,
  plan_limit_reached: 402,
  cross_origin_request: 403,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  idempotency_key_reused: 409,
  source_unavailable: 410,
  payload_too_large: 413,
  unsupported_language: 422,
  refactoring_unsupported: 422,
  assistance_unavailable: 422,
  rate_limited: 429,
  internal_error: 500,
  service_unavailable: 503,
};

interface Details {
  issues?: { path: string; message: string }[];
  retryAfterSeconds?: number;
}

/** An expected failure. The message is written for the API's caller. */
export class ApiError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details: Details = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = statuses[code];
  }
}

export const notFound = () => new ApiError('not_found', 'Nothing here, or it has expired.');

const CONNECTION_ERRORS = new Set([
  ...['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND'],
  ...['57P01', '57P02', '57P03', '53300', '08000', '08003', '08006'],
]);

/** Whether PostgreSQL could not be reached. Drizzle wraps the driver's error. */
export function isDatabaseOutage(error: unknown): boolean {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ('code' in current && CONNECTION_ERRORS.has(String(current.code))) return true;
    if (/connection (timeout|terminated)|timeout exceeded when trying/i.test(current.message)) {
      return true;
    }
    if (current instanceof AggregateError && current.errors.some(isDatabaseOutage)) return true;
  }
  return false;
}

/** The PostgreSQL error behind a failed query, which Drizzle wraps. */
export function databaseError(error: unknown): DatabaseError | null {
  const cause = error instanceof Error ? (error.cause ?? error) : null;
  return cause instanceof DatabaseError ? cause : null;
}
