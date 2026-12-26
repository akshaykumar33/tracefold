import { InfoIcon, WarningIcon } from '@/components/icons';
import type { ReactNode } from 'react';

/** Errors are announced immediately; other notices wait for a pause. */
export function Notice({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'error';
  title: string;
  children?: ReactNode;
}) {
  const isError = tone === 'error';
  const Icon = isError ? WarningIcon : InfoIcon;
  const colors = isError ? 'border-danger bg-danger-wash' : 'border-line bg-surface';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex gap-3 rounded-md border p-4 ${colors}`}
    >
      <Icon
        weight="duotone"
        aria-hidden
        className={`mt-0.5 size-5 shrink-0 ${isError ? 'text-danger' : 'text-muted'}`}
      />
      <div className="min-w-0 text-sm">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-1 text-muted">{children}</div>}
      </div>
    </div>
  );
}
