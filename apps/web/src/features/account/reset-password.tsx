'use client';

import Link from 'next/link';
import { useState } from 'react';
import { buttonClass } from '@/components/button';
import { Notice } from '@/components/notice';
import { authApi } from '@/lib/auth-client';
import { useFragment } from '@/lib/use-fragment';
import { AuthPage } from './auth-page';
import { Form } from './form';
import { NewPasswordField } from './password-field';

export function ResetPassword() {
  const token = useFragment();
  const [isDone, setIsDone] = useState(false);
  if (isDone) {
    return (
      <AuthPage title="Your password is changed">
        <p className="text-muted">You were signed out everywhere. Sign in with the new password.</p>
        <Link href="/sign-in" className={`${buttonClass()} justify-self-start`}>
          Sign in
        </Link>
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Choose a new password">
      {token === '' ? (
        <Notice tone="error" title="This link is incomplete">
          Open the link in the email again, or{' '}
          <Link href="/forgot-password" className="link">
            ask for a new one
          </Link>
          .
        </Notice>
      ) : (
        <Form
          submit="Change password"
          failure="Your password was not changed"
          action={(value) => authApi.resetPassword(token ?? '', value('newPassword'))}
          onDone={() => setIsDone(true)}
        >
          <NewPasswordField label="New password" />
        </Form>
      )}
    </AuthPage>
  );
}
