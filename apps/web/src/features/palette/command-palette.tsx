'use client';

import type { Me } from '@tracefold/contracts';
import {
  ArrowElbowDownLeftIcon,
  ArticleIcon,
  BracketsCurlyIcon,
  BuildingsIcon,
  CircleHalfIcon,
  CodeIcon,
  CurrencyInrIcon,
  FilesIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PlusIcon,
  SignInIcon,
  SignOutIcon,
  SunIcon,
  TranslateIcon,
  UserIcon,
  UserPlusIcon,
} from '@/components/icons';
import { useRouter } from 'next/navigation';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { useMe } from '@/features/account/queries';
import { api } from '@/lib/api-client';
import { authApi } from '@/lib/auth-client';
import { chooseTheme, useIsMac } from '@/lib/browser-state';
import { leaveTo } from '@/lib/next-path';
import { type Command, matchCommands } from './commands';

const pages = [
  { label: 'Analyze code', href: '/analyze', icon: CodeIcon },
  { label: 'Reports', href: '/analyses', icon: FilesIcon },
  { label: 'Languages', href: '/languages', icon: TranslateIcon },
  { label: 'Methodology', href: '/methodology', icon: ArticleIcon },
  { label: 'Pricing', href: '/pricing', icon: CurrencyInrIcon },
  { label: 'API guide', href: '/docs/api', icon: BracketsCurlyIcon },
] as const;
const signedInPages = [
  { label: 'Workspace settings', href: '/workspace', icon: BuildingsIcon },
  { label: 'Account settings', href: '/account', icon: UserIcon },
  { label: 'New organization', href: '/workspace/new', icon: PlusIcon },
] as const;
const signedOutPages = [
  { label: 'Sign in', href: '/sign-in', icon: SignInIcon },
  { label: 'Create an account', href: '/sign-up', icon: UserPlusIcon },
] as const;
const themes = [
  { theme: 'light', icon: SunIcon },
  { theme: 'dark', icon: MoonIcon },
  { theme: 'system', icon: CircleHalfIcon },
] as const;

function commandsFor(me: Me | undefined, open: (href: string) => void): Command[] {
  const goTo = ({ label, href, icon }: Pick<Command, 'label' | 'icon'> & { href: string }) => ({
    label,
    icon,
    kind: 'Pages',
    run: () => open(href),
  });
  const others = me?.workspaces.filter(({ id }) => id !== me.active_workspace_id) ?? [];
  return [
    ...pages.map(goTo),
    ...(me?.user ? signedInPages : signedOutPages).map(goTo),
    ...others.map(({ id, name }) => ({
      label: `Switch to ${name}`,
      icon: BuildingsIcon,
      kind: 'Workspaces',
      run: () => api.selectWorkspace(id).then(() => leaveTo('/analyses')),
    })),
    ...themes.map(({ theme, icon }) => ({
      icon,
      label: `Use the ${theme} theme`,
      kind: 'Theme',
      run: () => chooseTheme(theme),
    })),
    ...(me?.user
      ? [
          {
            label: 'Sign out',
            icon: SignOutIcon,
            kind: 'Account',
            run: () => authApi.signOut().then(() => leaveTo('/')),
          },
        ]
      : []),
  ];
}

/** Focus stays in the field. The arrow keys move a selection that is read out. */
function Palette({ close }: { close: () => void }) {
  const router = useRouter();
  const { data: me } = useMe();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const listId = useId();
  const selectedOption = useRef<HTMLLIElement>(null);
  const matches = matchCommands(
    commandsFor(me, (href) => router.push(href as '/')),
    query,
  );
  useEffect(() => {
    // Not returned: newer browsers answer with a promise, which is no clean-up.
    void selectedOption.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  async function run(command: Command | undefined) {
    if (!command) return;
    try {
      await command.run();
      close();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'That did not work. Try again.');
    }
  }
  function onKeyDown(event: KeyboardEvent) {
    // While composing a character, these keys belong to the input method.
    if (event.nativeEvent.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && matches.length > 0) {
      setSelected((selected + step + matches.length) % matches.length);
    } else if (event.key === 'Enter') {
      void run(matches[selected]);
    } else return;
    event.preventDefault();
  }
  const numbered = matches.map((command, index) => ({ command, index }));
  const groups = Object.entries(Object.groupBy(numbered, ({ command }) => command.kind));
  return (
    <>
      <div className="flex items-center gap-3 border-b border-line px-4.5">
        <MagnifyingGlassIcon weight="bold" aria-hidden className="size-5 shrink-0 text-muted" />
        <input
          autoFocus
          role="combobox"
          aria-label="Go to a page or action"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={matches[selected] && `${listId}-${selected}`}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder="Search pages and actions"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelected(0);
            setProblem(null);
          }}
          onKeyDown={onKeyDown}
          className="min-h-15 w-full min-w-0 bg-transparent text-lg outline-none placeholder:text-muted"
        />
      </div>
      <ul
        id={listId}
        role="listbox"
        aria-label="Pages and actions"
        className="max-h-[min(26rem,55dvh)] scroll-py-2 overflow-y-auto p-2 empty:hidden"
      >
        {groups.map(([kind, group = []]) => (
          <li key={kind} role="group" aria-label={kind} className="not-first:mt-1">
            <p aria-hidden className="menu-heading">
              {kind}
            </p>
            <ul role="presentation">
              {group.map(({ command, index }) => {
                const { label, icon: Icon } = command;
                const isSelected = index === selected;
                return (
                  <li
                    key={label}
                    ref={isSelected ? selectedOption : undefined}
                    id={`${listId}-${index}`}
                    role="option"
                    data-command
                    aria-selected={isSelected}
                    onPointerMove={() => setSelected(index)}
                    onClick={() => void run(command)}
                    className="group menu-item flex min-h-11 items-center gap-3"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-[7px] bg-accent-wash text-ink group-aria-selected:bg-transparent group-aria-selected:text-on-accent">
                      <Icon weight="duotone" aria-hidden className="size-4.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    <ArrowElbowDownLeftIcon
                      weight="bold"
                      aria-hidden
                      className="size-4 shrink-0 opacity-0 group-aria-selected:opacity-100"
                    />
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
      <p role="status" className="px-6 py-10 text-center text-sm text-muted empty:hidden">
        {matches.length === 0 && 'Nothing matches. Try another word.'}
      </p>
      {problem && (
        <p role="alert" className="px-5 pb-4 text-sm text-danger">
          {problem}
        </p>
      )}
      <p
        aria-hidden
        className="flex gap-5 border-t border-line px-4.5 py-3 text-xs text-muted pointer-coarse:hidden"
      >
        {[
          ['↑↓', 'Move'],
          ['↵', 'Open'],
          ['Esc', 'Close'],
        ].map(([key, meaning]) => (
          <span key={key} className="flex items-center gap-1.5">
            <kbd className="grid min-w-6 place-items-center rounded-[5px] border border-line bg-sunken px-1 font-sans font-semibold">
              {key}
            </kbd>
            {meaning}
          </span>
        ))}
      </p>
    </>
  );
}

export function CommandPalette() {
  const dialog = useRef<HTMLDialogElement>(null);
  /** Counted, so that each opening starts afresh and the last one can fade out with its content. */
  const [opening, setOpening] = useState(0);
  const isMac = useIsMac();
  function open() {
    setOpening((count) => count + 1);
    dialog.current?.showModal();
  }
  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return;
      if (event.shiftKey || event.altKey || event.defaultPrevented) return;
      // The code editor starts its own shortcuts with these keys.
      if (event.target instanceof Element && event.target.closest('.monaco-editor')) return;
      // Another dialog is waiting for an answer, or this one is open.
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      open();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  return (
    <>
      <button
        type="button"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={open}
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 text-sm text-muted transition-colors hover:bg-sunken hover:text-ink md:mr-1 md:min-h-9 md:border md:border-line md:px-3"
      >
        <MagnifyingGlassIcon weight="bold" aria-hidden className="size-4" />
        <span className="sr-only">Go to a page or action</span>
        <span aria-hidden className="mr-6 max-lg:hidden">
          Search
        </span>
        <kbd aria-hidden className="font-sans max-md:hidden">
          {isMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Go to a page or action"
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        className="menu pop mx-auto mt-[12vh] w-[min(40rem,calc(100vw-2rem))] overflow-hidden p-0"
      >
        {opening > 0 && <Palette key={opening} close={() => dialog.current?.close()} />}
      </dialog>
    </>
  );
}
