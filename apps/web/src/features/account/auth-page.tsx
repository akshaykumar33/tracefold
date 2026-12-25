import type { ReactNode } from 'react';

export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-20">
      <h1 className="text-xl">{title}</h1>
      <div className="mt-6 grid gap-6">{children}</div>
    </div>
  );
}
