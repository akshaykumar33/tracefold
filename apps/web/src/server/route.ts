import 'server-only';
import { randomUUID } from 'node:crypto';
import type { ErrorResponse } from '@tracefold/contracts';
import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { env } from './env';
import { ApiError, isDatabaseOutage, notFound } from './errors';
import { describeError, log } from './log';

/** JSON escaping can expand source sixfold, so this is above the source limit. */
const MAX_BODY_BYTES = 640_000;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

type Params = Record<string, string | string[]>;
type Handler = (request: NextRequest, params: Params) => Promise<NextResponse> | NextResponse;

/**
 * Refuse writes that another site triggered in a visitor's browser. Browsers
 * always send Origin on these; other clients send none and hold no cookie
 * that they were not given.
 */
function checkOrigin(request: NextRequest): void {
  if (SAFE_METHODS.has(request.method)) return;
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(env().APP_URL).origin) {
    throw new ApiError('cross_origin_request', 'This request came from another site.');
  }
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isDatabaseOutage(error)) {
    return new ApiError('service_unavailable', 'Tracefold is temporarily unavailable. Try again.', {
      retryAfterSeconds: 5,
    });
  }
  return new ApiError('internal_error', 'Something went wrong on our side.');
}

function errorResponse(error: ApiError, requestId: string): NextResponse {
  const { issues, retryAfterSeconds } = error.details;
  const body: ErrorResponse = {
    error: {
      code: error.code,
      message: error.message,
      request_id: requestId,
      ...(issues && { issues }),
    },
  };
  const headers = retryAfterSeconds ? { 'Retry-After': String(retryAfterSeconds) } : undefined;
  return NextResponse.json(body, { status: error.status, ...(headers && { headers }) });
}

/** Every API endpoint goes through here, so none can forget a safeguard. */
export function route(name: string, handler: Handler) {
  return async (
    request: NextRequest,
    context: { params: Promise<Params> },
  ): Promise<NextResponse> => {
    const requestId = randomUUID();
    const started = performance.now();
    let response: NextResponse;
    try {
      checkOrigin(request);
      response = await handler(request, await context.params);
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.status >= 500) {
        log('error', 'request_error', { request_id: requestId, ...describeError(error) });
      }
      response = errorResponse(apiError, requestId);
    }
    response.headers.set('X-Request-Id', requestId);
    response.headers.set('X-Robots-Tag', 'noindex');
    if (!response.headers.has('Cache-Control')) {
      response.headers.set('Cache-Control', 'private, no-store');
    }
    log('info', 'request', {
      request_id: requestId,
      method: request.method,
      route: name,
      status: response.status,
      duration_ms: Math.round(performance.now() - started),
    });
    return response;
  };
}

export function idParam(params: Params, name = 'id'): string {
  const id = z.uuid().safeParse(params[name]);
  if (!id.success) throw notFound();
  return id.data;
}

/** Reads at most the limit, whatever Content-Length claims. */
export async function readJson(request: NextRequest): Promise<unknown> {
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    throw new ApiError('invalid_request', 'Send JSON with Content-Type: application/json.');
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) {
      throw new ApiError('payload_too_large', 'The request body is too large.');
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError('invalid_request', 'The request body is not valid JSON.');
  }
}

export function parseBody<Schema extends z.ZodType>(
  schema: Schema,
  body: unknown,
): z.output<Schema> {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const issues = result.error.issues.map(({ path, message }) => ({
    path: path.join('.'),
    message,
  }));
  throw new ApiError('invalid_request', 'Some fields are missing or invalid.', { issues });
}

export const parseQuery = <Schema extends z.ZodType>(schema: Schema, request: NextRequest) =>
  parseBody(schema, Object.fromEntries(request.nextUrl.searchParams));

export function idempotencyKey(request: NextRequest): string | null {
  const key = request.headers.get('idempotency-key');
  if (key !== null && !/^[\x21-\x7e]{8,128}$/.test(key)) {
    throw new ApiError('invalid_request', 'Idempotency-Key must be 8 to 128 visible characters.');
  }
  return key;
}
