import {
  createAnalysisSchema,
  languageIdSchema,
  MAX_SOURCE_BYTES,
  pageQuerySchema,
} from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { findAccess, withActions } from '@/server/access';
import { createAnalysis, listAnalyses } from '@/server/analyses';
import { ApiError } from '@/server/errors';
import { limitSubmissions } from '@/server/rate-limit';
import { idempotencyKey, parseBody, parseQuery, readJson, route } from '@/server/route';
import { newGuest, setSessionCookie } from '@/server/session';

const claimsSchema = z.object({ language: z.string(), source: z.string() });

/** Two mistakes common enough to deserve an error code of their own. */
function checkCommonMistakes(body: unknown): void {
  const claims = claimsSchema.safeParse(body);
  if (!claims.success) return;
  if (!languageIdSchema.safeParse(claims.data.language).success) {
    throw new ApiError(
      'unsupported_language',
      'This language is not supported yet. See /api/v1/languages.',
    );
  }
  if (Buffer.byteLength(claims.data.source) > MAX_SOURCE_BYTES) {
    throw new ApiError('payload_too_large', `Source is limited to ${MAX_SOURCE_BYTES} bytes.`);
  }
}

export const POST = route('POST /analyses', async (request) => {
  const key = idempotencyKey(request);
  const body = await readJson(request);
  checkCommonMistakes(body);
  const submission = parseBody(createAnalysisSchema, body);
  const access = await findAccess(request, 'analysis:create');
  await limitSubmissions(request);

  const owner = access?.workspaceId ?? newGuest();
  const analysis = await createAnalysis(owner, submission, key);
  const response = NextResponse.json(withActions(analysis, access), {
    status: 202,
    headers: { Location: `/api/v1/analyses/${analysis.id}` },
  });
  if (typeof owner !== 'string') setSessionCookie(response, owner);
  return response;
});

export const GET = route('GET /analyses', async (request) => {
  const page = parseQuery(pageQuerySchema, request);
  const access = await findAccess(request, 'analysis:read');
  return NextResponse.json(
    access ? await listAnalyses(access.workspaceId, page) : { data: [], next_cursor: null },
  );
});
