import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClass } from '@/components/button';
import { AuthPage } from '@/features/account/auth-page';

export const metadata: Metadata = { title: 'Email confirmation', robots: { index: false } };

export default async function EmailConfirmedPage({ searchParams }: PageProps<'/email-confirmed'>) {
  const { error } = await searchParams;
  if (error) {
    return (
      <AuthPage title="This link no longer works">
        <p className="text-muted">
          It was used already or is older than an hour. Sign in, and we will offer to send a new one
          if you still need it.
        </p>
        <Link href="/sign-in" className={`${buttonClass()} justify-self-start`}>
          Sign in
        </Link>
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Your address is confirmed">
      <p className="text-muted">
        You are signed in. If you came here from an invitation, open it from the email again.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/analyze" className={buttonClass()}>
          Analyze code
        </Link>
        <Link href="/analyses" className={buttonClass('secondary')}>
          See your reports
        </Link>
      </div>
    </AuthPage>
  );
}
