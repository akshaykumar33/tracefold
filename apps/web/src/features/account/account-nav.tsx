'use client';

import { Menu } from '@base-ui/react/menu';
import { useMutation } from '@tanstack/react-query';
import type { Me } from '@tracefold/contracts';
import Link from 'next/link';
import {
  BuildingsIcon,
  CaretDownIcon,
  CheckIcon,
  FilesIcon,
  PlusIcon,
  SignOutIcon,
  UserIcon,
} from '@/components/icons';
import { buttonClass } from '@/components/button';
import { Monogram } from '@/components/monogram';
import { api } from '@/lib/api-client';
import { authApi } from '@/lib/auth-client';
import { leaveTo } from '@/lib/next-path';
import { useMe } from './queries';

const links = [
  { href: '/analyses', label: 'Reports', icon: FilesIcon },
  { href: '/workspace', label: 'Workspace', icon: BuildingsIcon },
  { href: '/account', label: 'Account', icon: UserIcon },
] as const;

const item = 'menu-item flex min-h-10 items-center gap-2.5';
const separator = <Menu.Separator className="mx-2.5 my-1.5 h-px bg-line" />;

function AccountMenu({ me }: { me: Me }) {
  const select = useMutation({
    mutationFn: api.selectWorkspace,
    onSuccess: () => leaveTo('/analyses'),
  });
  const signOut = useMutation({ mutationFn: authApi.signOut, onSuccess: () => leaveTo('/') });
  const active = me.workspaces.find(({ id }) => id === me.active_workspace_id);
  const name = active?.name ?? me.user?.name ?? '';
  const problem = select.error ?? signOut.error;
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger className="-mr-2 flex min-h-11 items-center gap-2 rounded-md px-2 text-sm font-medium transition-colors hover:bg-sunken data-popup-open:bg-sunken sm:max-w-60">
        <Monogram name={name} className="size-7 text-xs" />
        <span className="sr-only">Account and workspace: </span>
        <span className="truncate max-sm:sr-only">{name}</span>
        <CaretDownIcon weight="bold" aria-hidden className="size-3.5 shrink-0 text-muted" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={8} className="z-20 outline-none">
          <Menu.Popup className="menu w-72 p-1.5">
            <div className="px-2.5 pt-2 pb-2.5 text-sm">
              <p className="truncate font-semibold">{me.user?.name}</p>
              <p className="truncate text-muted">{me.user?.email}</p>
            </div>
            {separator}
            <Menu.RadioGroup
              value={select.variables ?? me.active_workspace_id}
              onValueChange={(id: string) => select.mutate(id)}
              disabled={select.isPending}
            >
              <Menu.GroupLabel className="menu-heading">Workspaces</Menu.GroupLabel>
              {me.workspaces.map((workspace) => (
                <Menu.RadioItem
                  key={workspace.id}
                  value={workspace.id}
                  closeOnClick={false}
                  className={item}
                >
                  <Monogram name={workspace.name} className="size-6 text-[0.6875rem]" />
                  <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
                  <Menu.RadioItemIndicator>
                    <CheckIcon weight="bold" aria-hidden className="size-4" />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
            <Menu.LinkItem render={<Link href="/workspace/new" />} closeOnClick className={item}>
              <span className="grid size-6 place-items-center">
                <PlusIcon weight="bold" aria-hidden className="size-4" />
              </span>
              New organization
            </Menu.LinkItem>
            {separator}
            {links.map(({ href, label, icon: Icon }) => (
              <Menu.LinkItem key={href} render={<Link href={href} />} closeOnClick className={item}>
                <span className="grid size-6 place-items-center">
                  <Icon weight="duotone" aria-hidden className="size-4.5" />
                </span>
                {label}
              </Menu.LinkItem>
            ))}
            {separator}
            <Menu.Item
              disabled={signOut.isPending}
              closeOnClick={false}
              onClick={() => signOut.mutate()}
              className={item}
            >
              <span className="grid size-6 place-items-center">
                <SignOutIcon weight="duotone" aria-hidden className="size-4.5" />
              </span>
              Sign out
            </Menu.Item>
            {problem && (
              <p role="alert" className="px-2.5 py-2 text-sm text-danger">
                {problem.message}
              </p>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function AccountNav() {
  const { data: me } = useMe();
  if (!me) return <span className="min-h-11" />;
  if (me.user) return <AccountMenu me={me} />;
  return (
    <>
      <Link
        href="/sign-in"
        className="flex min-h-11 items-center rounded-md px-2 text-sm font-semibold whitespace-nowrap text-accent hover:text-accent-hover lg:px-3"
      >
        Sign in
      </Link>
      <Link href="/sign-up" className={`${buttonClass()} max-lg:hidden`}>
        Create account
      </Link>
    </>
  );
}
