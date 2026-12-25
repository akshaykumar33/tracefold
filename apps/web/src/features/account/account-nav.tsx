'use client';

import { useMutation } from '@tanstack/react-query';
import type { Me } from '@tracefold/contracts';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { api } from '@/lib/api-client';
import { authApi } from '@/lib/auth-client';
import { leaveTo } from '@/lib/next-path';
import { useMe } from './queries';

const item =
  'flex min-h-11 w-full items-center rounded-md px-1.5 text-left text-sm font-medium hover:bg-sunken';

const links = [
  { href: '/analyses', label: 'Reports' },
  { href: '/workspace', label: 'Workspace' },
  { href: '/account', label: 'Account' },
] as const;

function WorkspaceSelect({ me }: { me: Me }) {
  const select = useMutation({
    mutationFn: api.selectWorkspace,
    onSuccess: () => leaveTo('/analyses'),
  });
  return (
    <div className="border-b border-line p-3">
      <label className="block text-sm font-medium">
        Workspace
        <select
          value={select.variables ?? me.active_workspace_id ?? ''}
          disabled={select.isPending}
          onChange={(event) => select.mutate(event.target.value)}
          className="mt-1.5 min-h-11 w-full rounded-md border border-line-strong bg-surface px-2"
        >
          {me.workspaces.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {select.isError && (
        <p role="alert" className="mt-1.5 text-sm text-danger">
          {select.error.message}
        </p>
      )}
      <Link href="/workspace/new" className="link mt-2 inline-flex min-h-11 items-center text-sm">
        New organization
      </Link>
    </div>
  );
}

/** A native popover: Escape and clicking elsewhere close it, focus returns. */
function AccountMenu({ me }: { me: Me }) {
  const menu = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const signOut = useMutation({ mutationFn: authApi.signOut, onSuccess: () => leaveTo('/') });
  const active = me.workspaces.find(({ id }) => id === me.active_workspace_id);
  useEffect(() => menu.current?.hidePopover(), [pathname]);
  return (
    <>
      <button
        type="button"
        popoverTarget="account-menu"
        className="-mr-2 flex min-h-11 max-w-[55vw] items-center gap-1.5 rounded-md px-2 text-sm font-medium hover:bg-sunken sm:max-w-60"
      >
        <span className="sr-only">Account and workspace: </span>
        <span className="truncate">{active?.name ?? me.user?.name}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
      </button>
      <div
        ref={menu}
        id="account-menu"
        popover="auto"
        className="inset-auto top-14 right-4 m-0 w-72 rounded-md border border-line bg-surface text-ink sm:right-6"
      >
        <p className="truncate border-b border-line px-3 py-3 text-sm text-muted">
          {me.user?.email}
        </p>
        <WorkspaceSelect me={me} />
        <nav aria-label="Account" className="p-1.5">
          {links.map(({ href, label }) => (
            <Link key={href} href={href} className={item}>
              {label}
            </Link>
          ))}
          <button
            type="button"
            className={item}
            disabled={signOut.isPending}
            onClick={() => signOut.mutate()}
          >
            Sign out
          </button>
          {signOut.isError && (
            <p role="alert" className="px-3 pb-2 text-sm text-danger">
              {signOut.error.message}
            </p>
          )}
        </nav>
      </div>
    </>
  );
}

export function AccountNav() {
  const { data: me } = useMe();
  if (!me) return <span className="min-h-11" />;
  if (me.user) return <AccountMenu me={me} />;
  return (
    <Link
      href="/sign-in"
      className="-mr-2 flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-accent hover:text-accent-hover"
    >
      Sign in
    </Link>
  );
}
