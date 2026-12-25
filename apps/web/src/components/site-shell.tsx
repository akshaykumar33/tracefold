import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ThemeChoice } from '@/lib/browser-state';
import { AccountNav } from '@/features/account/account-nav';
import { CommandPalette } from '@/features/palette/command-palette';
import { OfflineNotice } from './offline-notice';
import { ThemeSelect } from './theme-select';

const pages = [
  { href: '/analyze', label: 'Analyze' },
  { href: '/languages', label: 'Languages' },
  { href: '/methodology', label: 'Methodology' },
] as const;

const navLink =
  'flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-muted hover:text-ink sm:px-3';

/** Two offset sheets: the folded page the name refers to. */
function Mark() {
  return (
    <span aria-hidden className="relative block size-5">
      <span className="absolute top-0 left-0 h-4 w-3 rounded-[2px] bg-declared" />
      <span className="absolute right-0 bottom-0 h-4 w-3 rounded-[2px] bg-accent" />
    </span>
  );
}

export function SiteShell({ theme, children }: { theme: ThemeChoice; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-20 rounded-md bg-accent px-4 py-3 text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 px-4 sm:h-16 sm:px-6">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 font-bold tracking-tight">
            <Mark />
            Tracefold
          </Link>
          <nav
            aria-label="Main"
            className="order-last -mx-2 flex w-full sm:order-none sm:mr-auto sm:w-auto"
          >
            {pages.map(({ href, label }) => (
              <Link key={href} href={href} className={navLink}>
                {label}
              </Link>
            ))}
            {/* Four links do not fit a 320 px screen. The footer has this one too. */}
            <Link href="/pricing" className={`${navLink} max-sm:hidden`}>
              Pricing
            </Link>
          </nav>
          <div className="flex items-center gap-1">
            <CommandPalette />
            <AccountNav />
          </div>
        </div>
      </header>
      <OfflineNotice />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6">
          <p className="text-sm text-muted">
            Preview build.{' '}
            <Link className="link" href="/pricing">
              Pricing
            </Link>
            {', '}
            <Link className="link" href="/docs/api">
              API guide
            </Link>
          </p>
          <ThemeSelect initial={theme} />
        </div>
      </footer>
    </div>
  );
}
