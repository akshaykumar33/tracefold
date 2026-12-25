import { type NextRequest, NextResponse } from 'next/server';
import { ADDRESS_HEADER, auth } from '@/server/auth';
import { clientAddress } from '@/server/rate-limit';
import { readJson, route } from '@/server/route';

/** Better Auth's endpoints. Paths can hold tokens, so none is ever logged. */
async function handle(request: NextRequest): Promise<NextResponse> {
  const { method, url } = request;
  const headers = new Headers(request.headers);
  headers.set(ADDRESS_HEADER, clientAddress(request));
  // The body is written again, so its old length no longer applies.
  headers.delete('content-length');
  const body = method === 'POST' ? JSON.stringify(await readJson(request)) : null;
  // Built from parts: copying a NextRequest throws in the production build.
  const response = await auth().handler(new Request(url, { method, headers, body }));
  const { status, headers: replyHeaders } = response;
  return new NextResponse(response.body, { status, headers: replyHeaders });
}

export const GET = route('GET /auth/*', handle);
export const POST = route('POST /auth/*', handle);
