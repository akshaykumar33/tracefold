'use client';

import { useState } from 'react';
import { Field } from '@/components/field';
import { Notice } from '@/components/notice';
import { authApi } from '@/lib/auth-client';
import { AuthPage } from './auth-page';
import { Form } from './form';

export function ForgotPassword() {
  const [email, setEmail] = useState<string | null>(null);
  return (
    <AuthPage title="Reset your password">
      {email ? (
        <Notice title="Check your email">
          If {email} has an account, a link to choose a new password is on its way. It works for one
          hour.
        </Notice>
      ) : (
        <Form
          submit="Email me a link"
          failure="The link was not sent"
          action={async (value) => {
            await authApi.requestReset(value('email'));
            setEmail(value('email'));
          }}
        >
          <Field label="Email" name="email" type="email" autoComplete="email" required />
        </Form>
      )}
    </AuthPage>
  );
}
