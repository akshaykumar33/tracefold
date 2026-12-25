'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Field } from '@/components/field';
import { AuthError, authApi } from '@/lib/auth-client';
import { leaveTo, safeNextPath } from '@/lib/next-path';
import { AuthPage } from './auth-page';
import { Form } from './form';
import { CurrentPasswordField } from './password-field';
import { ResendConfirmation } from './resend-confirmation';

function SecondStep({ onDone }: { onDone: () => void }) {
  const [usesBackup, setUsesBackup] = useState(false);
  return (
    <AuthPage title="Enter your code">
      <Form
        key={String(usesBackup)}
        submit="Sign in"
        failure="You are not signed in yet"
        action={(value) =>
          usesBackup ? authApi.verifyBackupCode(value('code')) : authApi.verifyCode(value('code'))
        }
        onDone={onDone}
      >
        {usesBackup ? (
          <Field label="Backup code" name="code" autoComplete="off" required autoFocus />
        ) : (
          <Field
            label="Code from your authenticator app"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            title="6 digits"
            required
            autoFocus
          />
        )}
      </Form>
      <button
        type="button"
        className="link min-h-11 justify-self-start text-sm"
        onClick={() => setUsesBackup(!usesBackup)}
      >
        {usesBackup ? 'Use your authenticator app' : 'Use a backup code'}
      </button>
    </AuthPage>
  );
}

export function SignIn() {
  const next = safeNextPath(useSearchParams().get('next'));
  const [needsCode, setNeedsCode] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  if (needsCode) return <SecondStep onDone={() => leaveTo(next)} />;
  return (
    <AuthPage title="Sign in">
      <Form
        submit="Sign in"
        failure="You are not signed in"
        action={async (value) => {
          const email = value('email');
          setUnconfirmed(null);
          try {
            if (await authApi.signIn(email, value('currentPassword'))) setNeedsCode(true);
            else leaveTo(next);
          } catch (error) {
            const isUnconfirmed = error instanceof AuthError && error.code === 'EMAIL_NOT_VERIFIED';
            if (isUnconfirmed) setUnconfirmed(email);
            throw error;
          }
        }}
      >
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <CurrentPasswordField label="Password" />
      </Form>
      {unconfirmed && <ResendConfirmation email={unconfirmed} />}
      <p className="text-sm text-muted">
        <Link href="/forgot-password" className="link">
          Forgot your password?
        </Link>
      </p>
      <p className="text-sm text-muted">
        New here?{' '}
        <Link href="/sign-up" className="link">
          Create an account
        </Link>
      </p>
    </AuthPage>
  );
}
