'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { type ReactNode, useState } from 'react';
import { RequestError } from '@/lib/api-client';

/** Only failures that can go away by themselves are worth repeating. */
const isTransient = (error: Error) =>
  error instanceof RequestError && ['network', 'service_unavailable'].includes(error.code);

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: (count, error) => count < 3 && isTransient(error), staleTime: 30_000 },
        },
      }),
  );
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </MotionConfig>
  );
}
