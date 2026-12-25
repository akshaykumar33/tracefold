'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Field } from '@/components/field';
import { Notice } from '@/components/notice';
import { authApi } from '@/lib/auth-client';
import { AuthPage } from './auth-page';
import { Form } from './form';
import { NewPasswordField } from './password-field';
import { ResendConfirmation } from './resend-confirmation';

export function SignUp() {
  const [email, setEmail] = useState<string | null>(null);
  if (email) {
    return (
      <AuthPage title="Check your email">
        <Notice title={`We sent a link to ${email}`}>
          Open it within an hour to confirm the address and finish.
        </Notice>
        <ResendConfirmation email={email} />
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Create an account">
      <p className="text-muted">
        Keep your reports, and share them with a team. Work from this browser moves to your account.
      </p>
      <Form
        submit="Create account"
        failure="Your account was not created"
        action={async (value) => {
          await authApi.signUp(value('name'), value('email'), value('newPassword'));
          setEmail(value('email'));
        }}
      >
        <Field label="Name" name="name" autoComplete="name" required maxLength={100} />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <NewPasswordField />
      </Form>
      <p className="text-sm text-muted">
        Already have an account?{' '}
        <Link href="/sign-in" className="link">
          Sign in
        </Link>
      </p>
    </AuthPage>
  );
}
