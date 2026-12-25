'use client';

import type { Me } from '@tracefold/contracts';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { useMe } from '@/features/account/queries';
import { api } from '@/lib/api-client';
import { authApi } from '@/lib/auth-client';
import { chooseTheme, useIsMac } from '@/lib/browser-state';
import { leaveTo } from '@/lib/next-path';
import { type Command, matchCommands } from './commands';

const pages = [
  { label: 'Analyze code', href: '/analyze' },
  { label: 'Reports', href: '/analyses' },
  { label: 'Languages', href: '/languages' },
  { label: 'Methodology', href: '/methodology' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'API guide', href: '/docs/api' },
] as const;
const signedInPages = [
  { label: 'Workspace settings', href: '/workspace' },
  { label: 'Account settings', href: '/account' },
  { label: 'New organization', href: '/workspace/new' },
] as const;
const signedOutPages = [
  { label: 'Sign in', href: '/sign-in' },
  { label: 'Create an account', href: '/sign-up' },
] as const;
const themes = ['light', 'dark', 'system'] as const;

function commandsFor(me: Me | undefined, open: (href: string) => void): Command[] {
  const goTo = ({ label, href }: { label: string; href: string }): Command => ({
    label,
    kind: 'Page',
    run: () => open(href),
  });
  const others = me?.workspaces.filter(({ id }) => id !== me.active_workspace_id) ?? [];
  return [
    ...pages.map(goTo),
    ...(me?.user ? signedInPages : signedOutPages).map(goTo),
    ...others.map(({ id, name }) => ({
      label: `Switch to ${name}`,
      kind: 'Workspace',
      run: () => api.selectWorkspace(id).then(() => leaveTo('/analyses')),
    })),
    ...themes.map((theme) => ({
      label: `Use the ${theme} theme`,
      kind: 'Theme',
      run: () => chooseTheme(theme),
    })),
    ...(me?.user
      ? [
          {
            label: 'Sign out',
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
  return (
    <>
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
        placeholder="Type a page or action"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setSelected(0);
          setProblem(null);
        }}
        onKeyDown={onKeyDown}
        className="min-h-14 w-full border-b border-line bg-transparent px-4 text-base outline-none placeholder:text-muted"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Pages and actions"
        className="max-h-80 overflow-y-auto p-1.5"
      >
        {matches.map((command, index) => (
          <li
            key={`${index} ${command.label}`}
            ref={index === selected ? selectedOption : undefined}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === selected}
            onPointerMove={() => setSelected(index)}
            onClick={() => void run(command)}
            className="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-md px-3 text-sm aria-selected:bg-accent aria-selected:text-on-accent"
          >
            <span className="truncate font-medium">{command.label}</span>
            <span className={index === selected ? '' : 'text-muted'}>{command.kind}</span>
          </li>
        ))}
      </ul>
      <p role="status" className="px-4 pb-4 text-sm text-muted empty:hidden">
        {matches.length === 0 && 'Nothing matches. Try another word.'}
      </p>
      {problem && (
        <p role="alert" className="px-4 pb-4 text-sm text-danger">
          {problem}
        </p>
      )}
    </>
  );
}

export function CommandPalette() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [isOpen, setOpen] = useState(false);
  const isMac = useIsMac();
  function open() {
    setOpen(true);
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
        className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 text-sm text-muted hover:bg-sunken hover:text-ink"
      >
        <Search aria-hidden className="size-4" />
        <span className="sr-only">Go to a page or action</span>
        <kbd aria-hidden className="font-sans max-md:hidden">
          {isMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Go to a page or action"
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        className="mx-auto mt-[12vh] w-[min(34rem,calc(100vw-2rem))] rounded-md border border-line bg-surface p-0 text-ink"
      >
        {isOpen && <Palette close={() => dialog.current?.close()} />}
      </dialog>
    </>
  );
}
