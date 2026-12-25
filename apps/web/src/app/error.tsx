'use client';

import { Button } from '@/components/button';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
      <h1 className="text-2xl">This page stopped working</h1>
      <p className="mt-3 max-w-[60ch] text-muted">
        Nothing you submitted was lost. Loading it again usually helps.
      </p>
      <Button variant="primary" className="mt-8" onClick={reset}>
        Load again
      </Button>
    </div>
  );
}
