'use client';

import { useIsOffline } from '@/lib/browser-state';

export function OfflineNotice() {
  const isOffline = useIsOffline();
  return (
    <div role="status">
      {isOffline && (
        <p className="bg-declared-wash px-4 py-2 text-center text-sm">
          You are offline. Tracefold will carry on when the connection returns.
        </p>
      )}
    </div>
  );
}
