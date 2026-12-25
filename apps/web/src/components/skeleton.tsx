import type { ReactNode } from 'react';

/** Holds the shape of what is coming. Only the label is read out. */
export function Skeleton({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden>{children}</div>
    </div>
  );
}
