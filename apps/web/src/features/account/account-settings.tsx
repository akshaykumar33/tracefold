'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Field } from '@/components/field';
import { authApi } from '@/lib/auth-client';
import { leaveTo } from '@/lib/next-path';
import { Form } from './form';
import { CurrentPasswordField, NewPasswordField } from './password-field';
import { Section, SignedIn, type SignedInMe } from './signed-in';
import { TwoFactor } from './two-factor';

/** Enough to recognise a device; user agents say little more reliably. */
function describeBrowser(userAgent: string | null): string {
  const find = (names: Record<string, string>) =>
    Object.entries(names).find(([token]) => userAgent?.includes(token))?.[1];
  const browser = find({ 'Edg/': 'Edge', 'Firefox/': 'Firefox', 'Chrome/': 'Chrome' });
  const system = find({
    ...{ iPhone: 'iPhone', iPad: 'iPad', Android: 'Android' },
    ...{ Windows: 'Windows', 'Mac OS': 'macOS', Linux: 'Linux' },
  });
  const name = browser ?? find({ 'Safari/': 'Safari' });
  return [name, system].filter(Boolean).join(' on ') || 'Unknown browser';
}

function Sessions() {
  const queryClient = useQueryClient();
  const sessions = useQuery({
    queryKey: ['sessions'],
    queryFn: async () => {
      const [all, current] = await Promise.all([authApi.sessions(), authApi.currentSession()]);
      return all.map((session) => ({ ...session, isCurrent: session.id === current?.session.id }));
    },
  });
  const signOutOthers = useMutation({
    mutationFn: authApi.signOutOthers,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });
  if (sessions.isError) return <p className="text-sm text-danger">{sessions.error.message}</p>;
  if (!sessions.data) return <p className="text-sm text-muted">Loading</p>;
  return (
    <div className="grid gap-5">
      <ul className="grid gap-3 text-sm">
        {sessions.data.map(({ id, userAgent, updatedAt, isCurrent }) => (
          <li key={id}>
            <span className="font-medium">{describeBrowser(userAgent)}</span>
            {isCurrent && ' (this one)'}
            <span className="block text-muted">
              Last renewed {new Date(updatedAt).toLocaleString()}
            </span>
          </li>
        ))}
      </ul>
      {sessions.data.length > 1 && (
        <Button
          className="justify-self-start"
          disabled={signOutOthers.isPending}
          onClick={() => signOutOthers.mutate()}
        >
          Sign out all others
        </Button>
      )}
      {signOutOthers.isError && (
        <p role="alert" className="text-sm text-danger">
          {signOutOthers.error.message}
        </p>
      )}
    </div>
  );
}

function DeleteAccount() {
  const [password, setPassword] = useState('');
  return (
    <ConfirmDialog
      trigger="Delete account"
      title="Delete your account?"
      confirm="Delete account"
      cancel="Keep my account"
      failure="Your account was not deleted"
      disabled={password === ''}
      action={() => authApi.deleteAccount(password)}
      onDone={() => leaveTo('/')}
    >
      <p>
        This removes your personal workspace with its reports and code, and takes you out of every
        organization. It cannot be undone.
      </p>
      <Field
        label="Current password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
    </ConfirmDialog>
  );
}

function Settings({ me }: { me: SignedInMe }) {
  const queryClient = useQueryClient();
  return (
    <>
      <Section title="Profile" description="Members of your workspaces see this.">
        <Form
          submit="Save name"
          variant="secondary"
          failure="Your name was not saved"
          success="Saved."
          action={(value) => authApi.rename(value('name'))}
          onDone={() => void queryClient.invalidateQueries({ queryKey: ['me'] })}
        >
          <Field
            label="Name"
            name="name"
            autoComplete="name"
            defaultValue={me.user.name}
            required
            maxLength={100}
          />
          <p className="text-sm">
            <span className="block font-medium">Email</span>
            <span className="text-muted">{me.user.email}</span>
          </p>
        </Form>
      </Section>
      <Section title="Password" description="Changing it signs out your other browsers.">
        <Form
          submit="Change password"
          variant="secondary"
          failure="Your password was not changed"
          success="Changed."
          action={async (value, form) => {
            await authApi.changePassword(value('currentPassword'), value('newPassword'));
            form.reset();
          }}
          onDone={() => void queryClient.invalidateQueries({ queryKey: ['sessions'] })}
        >
          <CurrentPasswordField />
          <NewPasswordField label="New password" />
        </Form>
      </Section>
      <Section
        title="Two-factor sign-in"
        description="Asks for a code from your phone as well as your password."
      >
        <TwoFactor isEnabled={me.user.two_factor_enabled} />
      </Section>
      <Section title="Signed-in browsers">
        <Sessions />
      </Section>
      <Section title="Delete account">
        <DeleteAccount />
      </Section>
    </>
  );
}

export const AccountSettings = () => (
  <SignedIn title="Account">{(me) => <Settings me={me} />}</SignedIn>
);
