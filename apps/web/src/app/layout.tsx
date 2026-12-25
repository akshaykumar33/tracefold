import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { SiteShell } from '@/components/site-shell';
import type { ThemeChoice } from '@/lib/browser-state';
import { siteUrl } from '@/lib/site';
import './globals.css';

const description =
  'Measure code structure, record declared AI use, and get refactorings that have been checked.';

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: 'Tracefold: evidence about code, without guesses', template: '%s | Tracefold' },
  description,
  openGraph: { siteName: 'Tracefold', type: 'website', description },
};

export const viewport: Viewport = { colorScheme: 'light dark' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const saved = (await cookies()).get('theme')?.value;
  const theme: ThemeChoice = saved === 'light' || saved === 'dark' ? saved : 'system';
  return (
    <html lang="en" {...(theme !== 'system' && { 'data-theme': theme })}>
      <body>
        <Providers>
          <SiteShell theme={theme}>{children}</SiteShell>
        </Providers>
      </body>
    </html>
  );
}
