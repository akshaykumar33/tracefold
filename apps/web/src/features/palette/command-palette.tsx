'use client';

import { useQuery } from '@tanstack/react-query';
import type { AnalysisSummary, Me, Workspace } from '@tracefold/contracts';
import {
  ArrowElbowDownLeftIcon,
  ArticleIcon,
  BracketsCurlyIcon,
  BuildingsIcon,
  CheckIcon,
  CircleHalfIcon,
  ClockCounterClockwiseIcon,
  CodeIcon,
  CurrencyInrIcon,
  DevicesIcon,
  FileCodeIcon,
  FilesIcon,
  GaugeIcon,
  IdentificationBadgeIcon,
  KeyIcon,
  LockIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PlusIcon,
  ShieldCheckIcon,
  SignInIcon,
  SignOutIcon,
  SunIcon,
  TranslateIcon,
  UserIcon,
  UserPlusIcon,
  UsersThreeIcon,
} from '@/components/icons';
import { usePathname, useRouter } from 'next/navigation';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { can, useMe } from '@/features/account/queries';
import { sectionId } from '@/features/account/signed-in';
import { labelOf, outcome, plural } from '@/features/history/summary';
import { api } from '@/lib/api-client';
import { authApi } from '@/lib/auth-client';
import { chooseTheme, type ThemeChoice, useIsMac, useThemeChoice } from '@/lib/browser-state';
import { leaveTo } from '@/lib/next-path';
import { type Command, markTyped, matchCommands, readRecent, rememberCommand } from './commands';

const pages = [
  { label: 'Analyze code', href: '/analyze', icon: CodeIcon, keywords: 'new submit upload paste' },
  { label: 'Reports', href: '/analyses', icon: FilesIcon, keywords: 'history results' },
  { label: 'Languages', href: '/languages', icon: TranslateIcon, keywords: 'python typescript' },
  { label: 'Methodology', href: '/methodology', icon: ArticleIcon, keywords: 'how privacy ai' },
  { label: 'Pricing', href: '/pricing', icon: CurrencyInrIcon, keywords: 'plans cost limits' },
  { label: 'API guide', href: '/docs/api', icon: BracketsCurlyIcon, keywords: 'docs help rest' },
] as const;
const signedInPages = [
  { label: 'Workspace settings', href: '/workspace', icon: BuildingsIcon, keywords: 'team' },
  { label: 'Account settings', href: '/account', icon: UserIcon, keywords: 'profile name' },
  { label: 'New organization', href: '/workspace/new', icon: PlusIcon, keywords: 'create team' },
] as const;
const signedOutPages = [
  { label: 'Sign in', href: '/sign-in', icon: SignInIcon, keywords: 'login' },
  { label: 'Create an account', href: '/sign-up', icon: UserPlusIcon, keywords: 'register join' },
] as const;
const themes = [
  { theme: 'light', icon: SunIcon },
  { theme: 'dark', icon: MoonIcon },
  { theme: 'system', icon: CircleHalfIcon },
] as const;
const accountSections = [
  { label: 'Password', icon: LockIcon, keywords: 'change security' },
  {
    label: 'Two-factor sign-in',
    icon: ShieldCheckIcon,
    keywords: '2fa code authenticator security',
  },
  { label: 'Signed-in browsers', icon: DevicesIcon, keywords: 'sessions devices security' },
] as const;

/** The sections of the workspace page that this person will find there. */
function workspaceSections(workspace: Workspace) {
  const isOrganization = workspace.kind === 'organization';
  return [
    { label: 'Plan', icon: GaugeIcon, keywords: 'usage limits billing seats', isThere: true },
    { label: 'Members', icon: UsersThreeIcon, keywords: 'people team roles', isThere: true },
    {
      label: 'Invite someone',
      icon: UserPlusIcon,
      keywords: 'add member people',
      isThere: isOrganization && can(workspace, 'member:manage'),
    },
    {
      label: 'Custom roles',
      icon: IdentificationBadgeIcon,
      keywords: 'permissions',
      isThere: isOrganization && can(workspace, 'role:manage'),
    },
    {
      label: 'API keys',
      icon: KeyIcon,
      keywords: 'token secret',
      isThere: can(workspace, 'api_key:create'),
    },
    {
      label: 'Activity',
      icon: ClockCounterClockwiseIcon,
      keywords: 'audit log',
      isThere: can(workspace, 'audit:read'),
    },
  ].filter(({ isThere }) => isThere);
}

interface Here {
  me: Me | undefined;
  reports: AnalysisSummary[];
  path: string;
  theme: ThemeChoice;
  open: (href: string) => void;
}

function commandsFor({ me, reports, path, theme: chosen, open }: Here): Command[] {
  const goTo = ({
    href,
    ...page
  }: Pick<Command, 'label' | 'icon'> & { href: string; keywords: string }): Command => ({
    ...page,
    id: href,
    kind: 'Pages',
    isCurrent: href === path,
    run: () => open(href),
  });
  const goToSection =
    (page: string, hint: string) =>
    ({
      label,
      icon,
      keywords,
    }: Pick<Command, 'label' | 'icon'> & { keywords: string }): Command => {
      const href = `${page}#${sectionId(label)}`;
      return {
        id: href,
        label,
        icon,
        keywords,
        hint,
        kind: 'Settings',
        isDeep: true,
        run: () => open(href),
      };
    };
  const workspace = me?.workspaces.find(({ id }) => id === me.active_workspace_id);
  const others = me?.workspaces.filter((other) => other !== workspace) ?? [];
  return [
    ...pages.map(goTo),
    ...(me?.user ? [] : signedOutPages.map(goTo)),
    ...reports.map((report, index) => ({
      id: report.id,
      label: `${labelOf(report.language)} report`,
      icon: FileCodeIcon,
      kind: 'Latest reports',
      hint: [
        outcome(report),
        report.findings ? plural(report.findings, 'finding') : '',
        new Date(report.created_at).toLocaleDateString(undefined, {
          day: 'numeric',
          month: 'short',
        }),
      ]
        .filter(Boolean)
        .join(', '),
      isCurrent: path === `/analyses/${report.id}`,
      isDeep: index >= 3,
      run: () => open(`/analyses/${report.id}`),
    })),
    ...(me?.user ? signedInPages.map((page) => ({ ...goTo(page), kind: 'Settings' })) : []),
    ...(me?.user && workspace
      ? [
          ...workspaceSections(workspace).map(goToSection('/workspace', 'Workspace')),
          ...accountSections.map(goToSection('/account', 'Account')),
        ]
      : []),
    ...others.map(({ id, name }) => ({
      id,
      label: `Switch to ${name}`,
      icon: BuildingsIcon,
      kind: 'Workspaces',
      run: () => api.selectWorkspace(id).then(() => leaveTo('/analyses')),
    })),
    ...themes.map(({ theme, icon }) => ({
      id: `theme:${theme}`,
      icon,
      label: `Use the ${theme} theme`,
      kind: 'Theme',
      keywords: 'appearance colors mode',
      isCurrent: theme === chosen,
      run: () => chooseTheme(theme),
    })),
    ...(me?.user
      ? [
          {
            id: 'sign-out',
            label: 'Sign out',
            icon: SignOutIcon,
            kind: 'Account',
            keywords: 'log out logout leave',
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
  const path = usePathname();
  const theme = useThemeChoice('system');
  const latest = useQuery({
    queryKey: ['analyses', 'latest'],
    queryFn: () => api.analyses(null),
    enabled: !!me?.active_workspace_id,
    staleTime: 0,
  });
  const [recent] = useState(readRecent);
  const [query, setQuery] = useState('');
  /** By id, because reports arrive after the list is open and move what is below them. */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const listId = useId();
  const selectedOption = useRef<HTMLLIElement>(null);
  const found = matchCommands(
    commandsFor({
      me,
      reports: latest.data?.data ?? [],
      path,
      theme,
      open: (href) => router.push(href as '/'),
    }),
    query,
    recent,
  );
  const groups = Object.entries(Object.groupBy(found, ({ kind }) => kind));
  /** In the order they are shown, which the arrow keys follow. */
  const matches = groups.flatMap(([, group = []]) => group);
  const selected = Math.max(
    0,
    matches.findIndex(({ id }) => id === selectedId),
  );
  useEffect(() => {
    // Not returned: newer browsers answer with a promise, which is no clean-up.
    void selectedOption.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  async function run(command: Command | undefined) {
    if (!command) return;
    try {
      await command.run();
      // Reports have a list of their own.
      if (command.kind !== 'Latest reports') rememberCommand(command.id);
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
      setSelectedId(matches[(selected + step + matches.length) % matches.length]?.id ?? null);
    } else if (event.key === 'Enter') {
      void run(matches[selected]);
    } else return;
    event.preventDefault();
  }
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
          placeholder="Search pages, reports and settings"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelectedId(null);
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
        className="max-h-[min(31rem,58dvh)] scroll-py-2 overflow-y-auto p-2 empty:hidden"
      >
        {groups.map(([kind, group = []]) => (
          <li key={kind} role="group" aria-label={kind} className="not-first:mt-1">
            <p aria-hidden className="menu-heading">
              {kind}
            </p>
            <ul role="presentation">
              {group.map((command) => {
                const { id, label, hint, isCurrent, icon: Icon } = command;
                const index = matches.indexOf(command);
                const isSelected = index === selected;
                return (
                  <li
                    key={id}
                    ref={isSelected ? selectedOption : undefined}
                    id={`${listId}-${index}`}
                    role="option"
                    data-command
                    aria-selected={isSelected}
                    onPointerMove={() => setSelectedId(id)}
                    onClick={() => void run(command)}
                    className="group menu-item flex min-h-11 items-center gap-3"
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-[7px] bg-accent-wash text-ink group-aria-selected:bg-transparent group-aria-selected:text-on-fill">
                      <Icon weight="duotone" aria-hidden className="size-4.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {markTyped(label, query).map(({ text, isTyped }, part) =>
                        isTyped ? <mark key={part}>{text}</mark> : text,
                      )}
                    </span>
                    {(isCurrent || hint) && (
                      <span className="menu-hint flex min-w-0 shrink items-center gap-1.5 truncate text-xs font-normal">
                        {isCurrent && <CheckIcon weight="bold" aria-hidden className="size-3.5" />}
                        {isCurrent ? 'Current' : hint}
                      </span>
                    )}
                    <ArrowElbowDownLeftIcon
                      weight="bold"
                      aria-hidden
                      className="hidden size-4 shrink-0 group-aria-selected:block"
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
        <span aria-hidden className="mr-6 max-xl:hidden">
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
