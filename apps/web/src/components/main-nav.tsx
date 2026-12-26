'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { ListIcon } from './icons';

const pages = [
  { href: '/analyze', label: 'Analyze' },
  { href: '/languages', label: 'Languages' },
  { href: '/methodology', label: 'Methodology' },
  { href: '/pricing', label: 'Pricing' },
] as const;

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="mr-auto hidden lg:flex">
      {pages.map(({ href, label }) => {
        const isCurrent = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={isCurrent ? 'page' : undefined}
            className={`relative flex min-h-11 items-center px-3 text-sm font-medium transition-colors ${
              isCurrent ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            {isCurrent && (
              <motion.span
                layoutId="main-nav"
                transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                className="absolute inset-x-0 inset-y-1.5 rounded-md bg-sunken"
              />
            )}
            <span className="relative">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** The same pages, where they do not fit beside the logo. */
export function CompactNav() {
  const pathname = usePathname();
  const menu = useRef<HTMLElement>(null);
  return (
    <div className="lg:hidden">
      <button
        type="button"
        popoverTarget="compact-nav"
        className="-mr-2.5 grid size-11 place-items-center rounded-md transition-colors hover:bg-sunken"
      >
        <ListIcon weight="bold" aria-hidden className="size-5" />
        <span className="sr-only">Menu</span>
      </button>
      <nav
        ref={menu}
        id="compact-nav"
        popover="auto"
        aria-label="Main"
        className="menu pop inset-auto top-15 right-4 m-0 w-[min(18rem,calc(100vw-2rem))] p-1.5"
      >
        {pages.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? 'page' : undefined}
            onClick={() => menu.current?.hidePopover()}
            className="flex min-h-12 items-center rounded-[9px] px-3 font-semibold hover:bg-sunken aria-[current]:bg-accent-wash"
          >
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
