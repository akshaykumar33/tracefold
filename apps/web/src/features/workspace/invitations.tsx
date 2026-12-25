'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  covers,
  type CreateInvitation,
  rolePermissions,
  roles,
  type Workspace,
} from '@tracefold/contracts';
import { useState } from 'react';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Form } from '@/features/account/form';
import { api } from '@/lib/api-client';
import { listPermissions, roleFrom, RoleOptions, useCustomRoles } from './role-select';

export function Invitations({ workspace }: { workspace: Workspace }) {
  const queryClient = useQueryClient();
  const [role, setRole] = useState<string>(
    () =>
      (['developer', 'viewer'] as const).find((each) =>
        covers(workspace.permissions, rolePermissions[each]),
      ) ?? 'billing_manager',
  );
  const invitations = useQuery({
    queryKey: ['invitations', workspace.id],
    queryFn: () => api.invitations(workspace.id),
  });
  const refresh = () =>
    ['invitations', 'audit', 'usage'].forEach(
      (key) => void queryClient.invalidateQueries({ queryKey: [key, workspace.id] }),
    );
  const revoke = useMutation({
    mutationFn: (id: string) => api.revokeInvitation(workspace.id, id),
    onSettled: refresh,
  });
  const customRoles = useCustomRoles(workspace.id).data;
  const chosen = roleFrom(role) as Omit<CreateInvitation, 'email'>;
  const summary =
    chosen.role === 'custom'
      ? listPermissions(customRoles?.find(({ id }) => id === role)?.permissions ?? [])
      : roles[chosen.role].summary;
  return (
    <div className="grid gap-8">
      <Form
        submit="Send invitation"
        failure="The invitation was not sent"
        success="Invitation sent."
        action={async (value, form) => {
          await api.invite(workspace.id, { email: value('email'), ...chosen });
          form.reset();
        }}
        onDone={refresh}
      >
        <Field label="Email" name="email" type="email" autoComplete="off" required />
        <label className="block text-sm font-medium">
          Role
          <select
            value={role}
            onChange={(event) => setRole(event.target.value)}
            aria-describedby="role-summary"
            className="mt-1.5 block min-h-11 w-full rounded-md border border-line-strong bg-surface px-2 text-base"
          >
            <RoleOptions workspace={workspace} includeOwner={false} />
          </select>
        </label>
        <p id="role-summary" className="-mt-3 text-sm text-muted">
          {summary}.
        </p>
      </Form>
      {invitations.data && invitations.data.length > 0 && (
        <div>
          <h3 className="font-semibold">Waiting for an answer</h3>
          <ul className="mt-2 text-sm">
            {invitations.data.map(({ id, email, role_name, expires_at }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="font-medium break-all">{email}</p>
                  <p className="text-muted">
                    {role_name}, until {new Date(expires_at).toLocaleDateString()}
                  </p>
                </div>
                <Button
                  aria-label={`Withdraw the invitation for ${email}`}
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(id)}
                >
                  Withdraw
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(invitations.error ?? revoke.error) && (
        <p role="alert" className="text-sm text-danger">
          {(invitations.error ?? revoke.error)?.message}
        </p>
      )}
    </div>
  );
}
