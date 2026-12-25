import { type NextRequest, NextResponse } from 'next/server';
import { ADDRESS_HEADER, auth } from '@/server/auth';
import { clientAddress } from '@/server/rate-limit';
import { route } from '@/server/route';

/** Better Auth's endpoints. Paths can hold tokens, so none is ever logged. */
async function handle(request: NextRequest): Promise<NextResponse> {
  const headers = new Headers(request.headers);
  headers.set(ADDRESS_HEADER, clientAddress(request));
  const response = await auth().handler(new Request(request, { headers }));
  const { status, headers: replyHeaders } = response;
  return new NextResponse(response.body, { status, headers: replyHeaders });
}

export const GET = route('GET /auth/*', handle);
export const POST = route('POST /auth/*', handle);
