'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { roles } from '@tracefold/contracts';
import Link from 'next/link';
import { listPermissions } from './role-select';
import { useEffect } from 'react';
import { Button, buttonClass } from '@/components/button';
import { Notice } from '@/components/notice';
import { AuthPage } from '@/features/account/auth-page';
import { useMe } from '@/features/account/queries';
import { api } from '@/lib/api-client';
import { leaveTo } from '@/lib/next-path';
import { useFragment } from '@/lib/use-fragment';

const STORAGE_KEY = 'tracefold-invitation';

/** Signing in leaves this page, so the token waits in this tab until then. */
function useInvitationToken(): string | null | undefined {
  const fragment = useFragment();
  useEffect(() => {
    if (fragment) sessionStorage.setItem(STORAGE_KEY, fragment);
  }, [fragment]);
  if (fragment === undefined) return undefined;
  return fragment || sessionStorage.getItem(STORAGE_KEY);
}

export function AcceptInvitation() {
  const token = useInvitationToken();
  const { data: me } = useMe();
  const invitation = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => api.previewInvitation(token ?? ''),
    enabled: !!token,
  });
  const accept = useMutation({
    mutationFn: async () => {
      const { workspace_id } = await api.acceptInvitation(token ?? '');
      sessionStorage.removeItem(STORAGE_KEY);
      await api.selectWorkspace(workspace_id);
    },
    onSuccess: () => leaveTo('/analyses'),
  });

  if (token === null || invitation.isError) {
    return (
      <AuthPage title="This invitation cannot be used">
        <p className="text-muted">
          {invitation.error?.message ?? 'The link is incomplete. Open it from the email again.'}
        </p>
      </AuthPage>
    );
  }
  if (!invitation.data || !me) {
    return (
      <AuthPage title="Invitation">
        <p role="status" className="text-muted">
          Loading
        </p>
      </AuthPage>
    );
  }
  const { workspace_name, email, role, role_name, permissions } = invitation.data;
  return (
    <AuthPage title={`Join ${workspace_name}`}>
      <p className="text-muted">
        {email} was invited as {role_name}.{' '}
        {role === 'custom' ? listPermissions(permissions) : roles[role].summary}.
      </p>
      {!me.user ? (
        <div className="grid gap-4">
          <div className="flex flex-wrap gap-3">
            <Link href="/sign-in?next=/invitation" className={buttonClass()}>
              Sign in to join
            </Link>
            <Link href="/sign-up" className={buttonClass('secondary')}>
              Create an account
            </Link>
          </div>
          <p className="text-sm text-muted">
            Use {email}. After creating an account, open this invitation from the email again.
          </p>
        </div>
      ) : me.user.email === email ? (
        <Button
          variant="primary"
          className="justify-self-start"
          disabled={accept.isPending}
          onClick={() => accept.mutate()}
        >
          {accept.isPending ? 'Joining' : 'Join workspace'}
        </Button>
      ) : (
        <Notice tone="error" title="This invitation is for someone else">
          You are signed in as {me.user.email}. Sign out, then sign in as {email}.
        </Notice>
      )}
      {accept.isError && (
        <Notice tone="error" title="You have not joined yet">
          {accept.error.message}
        </Notice>
      )}
    </AuthPage>
  );
}
