'use client';

import type { Me } from '@tracefold/contracts';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { buttonClass } from '@/components/button';
import { Notice } from '@/components/notice';
import { Skeleton } from '@/components/skeleton';
import { useMe } from './queries';

export type SignedInMe = Me & { user: NonNullable<Me['user']> };

/** Shows its content to signed-in people, and everyone else how to become one. */
export function SignedIn({
  title,
  children,
}: {
  title: string;
  children: (me: SignedInMe) => ReactNode;
}) {
  const pathname = usePathname();
  const { data: me, error } = useMe();
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-xl">{title}</h1>
      <div className="mt-8">
        {error && !me ? (
          <Notice tone="error" title="This page could not be loaded">
            {error.message}
          </Notice>
        ) : !me ? (
          <Skeleton label="Loading">
            <div className="grid gap-10">
              {['a', 'b', 'c'].map((key) => (
                <div key={key} className="grid gap-x-10 gap-y-5 md:grid-cols-[16rem_minmax(0,1fr)]">
                  <div className="skeleton h-7 w-32" />
                  <div className="skeleton h-40" />
                </div>
              ))}
            </div>
          </Skeleton>
        ) : me.user ? (
          children({ ...me, user: me.user })
        ) : (
          <>
            <p className="mb-6 text-muted">Sign in to see this page.</p>
            <Link
              href={{ pathname: '/sign-in', query: { next: pathname } }}
              className={buttonClass()}
            >
              Sign in
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

/** Where the command palette sends people for one setting. */
export const sectionId = (title: string) => title.toLowerCase().replaceAll(' ', '-');

export function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={sectionId(title)}
      className="grid scroll-mt-20 gap-x-10 gap-y-5 py-5 md:grid-cols-[16rem_minmax(0,1fr)]"
    >
      <div>
        <h2 className="text-lg">{title}</h2>
        {description && <p className="mt-2 text-sm text-muted">{description}</p>}
      </div>
      <div className="panel min-w-0 p-5 sm:p-6">{children}</div>
    </section>
  );
}
