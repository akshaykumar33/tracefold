import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ThemeChoice } from '@/lib/browser-state';
import { AccountNav } from '@/features/account/account-nav';
import { CommandPalette } from '@/features/palette/command-palette';
import { MainNav } from './main-nav';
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

export function SiteShell({ theme, children }: { theme: ThemeChoice; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-20 rounded-md bg-accent px-4 py-3 text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <header className="on-cobalt top-0 z-10 sm:sticky">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 px-4 sm:h-16 sm:px-6">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 figure text-lg">
            <Mark />
            Tracefold
          </Link>
          <MainNav />
          <div className="flex items-center gap-1">
            <CommandPalette />
            <ThemeMenu initial={theme} />
            <AccountNav />
          </div>
        </div>
      </header>
      <OfflineNotice />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <footer className="on-cobalt">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-x-16 gap-y-10 px-4 py-14 sm:px-6">
          <div className="max-w-xs">
            <Mark className="size-12" />
            <p className="mt-4 text-sm text-muted">
              Evidence about code, without guesses. This is a preview build.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-16 gap-y-8">
            {footer.map(({ title, links }) => (
              <nav key={title} aria-label={title}>
                <p className="text-sm font-semibold">{title}</p>
                <ul className="mt-1">
                  {links.map(({ href, label }) => (
                    <li key={href}>
                      <Link
                        href={href}
                        className="inline-flex min-h-9 items-center text-sm text-muted hover:text-ink hover:underline"
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
          <ThemeSwitch initial={theme} />
        </div>
      </footer>
    </div>
  );
}
