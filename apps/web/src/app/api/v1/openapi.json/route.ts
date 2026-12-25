import { openApiDocument } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { route } from '@/server/route';

export const GET = route('GET /openapi.json', () =>
  NextResponse.json(openApiDocument, { headers: { 'Cache-Control': 'public, max-age=3600' } }),
);
