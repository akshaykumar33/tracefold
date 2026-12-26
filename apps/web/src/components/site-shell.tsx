import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ThemeChoice } from '@/lib/browser-state';
import { AccountNav } from '@/features/account/account-nav';
import { CommandPalette } from '@/features/palette/command-palette';
import { ArrowUpRightIcon } from './icons';
import { CompactNav, MainNav } from './main-nav';
import { Mark } from './mark';
import { OfflineNotice } from './offline-notice';
import { ThemeMenu, ThemeSwitch } from './theme-picker';

const footer = [
  {
    title: 'Product',
    links: [
      { href: '/analyze', label: 'Analyze' },
      { href: '/languages', label: 'Languages' },
      { href: '/pricing', label: 'Pricing' },
    ],
  },
  {
    title: 'Reference',
    links: [
      { href: '/methodology', label: 'Methodology' },
      { href: '/docs/api', label: 'API guide' },
    ],
  },
] as const;

const REPOSITORY = 'https://github.com/akshaykumar33/tracefold';
const project = [
  { href: REPOSITORY, label: 'Source code' },
  { href: `${REPOSITORY}/blob/main/docs/STATUS.md`, label: 'What works today' },
  { href: `${REPOSITORY}/blob/main/CHANGELOG.md`, label: 'Changelog' },
  { href: `${REPOSITORY}/blob/main/SECURITY.md`, label: 'Report a vulnerability' },
] as const;

const footerLink =
  'inline-flex min-h-9 items-center gap-1 text-sm text-muted hover:text-ink hover:underline';

export function SiteShell({ theme, children }: { theme: ThemeChoice; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-20 rounded-md bg-fill px-4 py-3 text-on-fill focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="chrome top-0 z-10 sm:sticky">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-x-4 px-4 sm:px-6 lg:gap-x-6">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 figure text-lg">
            <Mark />
            <span className="max-[22.5rem]:sr-only">Tracefold</span>
          </Link>
          <MainNav />
          <div className="flex items-center gap-1">
            <CommandPalette />
            <ThemeMenu initial={theme} />
            <AccountNav />
            <CompactNav />
          </div>
        </div>
      </header>
      <OfflineNotice />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <footer className="chrome">
        <div className="mx-auto max-w-7xl px-4 pt-16 pb-8 sm:px-6">
          <div className="grid gap-x-10 gap-y-12 lg:grid-cols-[1fr_auto]">
            <div>
              <Link href="/" className="inline-flex items-center gap-3 figure text-2xl">
                <Mark className="size-12" />
                Tracefold
              </Link>
              <p className="mt-5 max-w-[34ch] text-lg text-muted">
                Evidence about code, without guesses.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 lg:gap-x-16">
              {footer.map(({ title, links }) => (
                <nav key={title} aria-label={title}>
                  <p className="text-sm font-semibold">{title}</p>
                  <ul className="mt-2">
                    {links.map(({ href, label }) => (
                      <li key={href}>
                        <Link href={href} className={footerLink}>
                          {label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
              <nav aria-label="Project">
                <p className="text-sm font-semibold">Project</p>
                <ul className="mt-2">
                  {project.map(({ href, label }) => (
                    <li key={href}>
                      <a href={href} className={footerLink}>
                        {label}
                        <ArrowUpRightIcon weight="bold" aria-hidden className="size-3" />
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
          </div>
          <div className="mt-14 flex flex-wrap items-end justify-between gap-6 border-t border-line pt-8">
            <p className="max-w-[52ch] text-sm text-muted">
              This is a preview. Payments are off, and no model that estimates AI use has been
              released.
            </p>
            <ThemeSwitch initial={theme} />
          </div>
        </div>
      </footer>
    </div>
  );
}
