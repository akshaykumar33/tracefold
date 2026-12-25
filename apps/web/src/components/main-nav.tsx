'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const pages = [
  { href: '/analyze', label: 'Analyze' },
  { href: '/languages', label: 'Languages' },
  { href: '/methodology', label: 'Methodology' },
  // Four links do not fit a 320 px screen. The footer has this one too.
  { href: '/pricing', label: 'Pricing', className: 'max-sm:hidden' },
] as const;

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="order-last -mx-2 flex w-full sm:order-none sm:mr-auto sm:w-auto"
    >
      {pages.map(({ href, label, ...page }) => {
        const isCurrent = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={isCurrent ? 'page' : undefined}
            className={`relative flex min-h-11 items-center px-2 text-sm font-medium transition-colors sm:px-3 ${
              isCurrent ? 'text-ink' : 'text-muted hover:text-ink'
            } ${'className' in page ? page.className : ''}`}
          >
            {isCurrent && (
              <motion.span
                layoutId="main-nav"
                transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                className="absolute inset-x-0 inset-y-1.5 rounded-md bg-accent-wash"
              />
            )}
            <span className="relative">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
