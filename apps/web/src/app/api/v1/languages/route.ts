import { languages, plannedLanguages } from '@tracefold/contracts';
import { NextResponse } from 'next/server';
import { route } from '@/server/route';

export const GET = route('GET /languages', () =>
  NextResponse.json(
    { data: languages, planned: plannedLanguages },
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  ),
);
