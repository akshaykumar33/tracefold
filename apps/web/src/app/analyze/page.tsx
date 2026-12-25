import type { Metadata } from 'next';
import { AnalyzeForm } from '@/features/analyze/analyze-form';
import { env } from '@/server/env';

export const metadata: Metadata = {
  title: 'Analyze code',
  description: 'Paste Python, JavaScript or TypeScript and get a report on its structure.',
  alternates: { canonical: '/analyze' },
};

export default function AnalyzePage() {
  const ttlMinutes = env().SOURCE_TTL_MINUTES;
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-xl">Analyze code</h1>
      <p className="mt-2 max-w-[70ch] text-sm text-muted">
        Your code is parsed, never run. It is stored encrypted and erased after {ttlMinutes}{' '}
        minutes, or as soon as you erase it yourself.
      </p>
      <AnalyzeForm />
    </div>
  );
}
