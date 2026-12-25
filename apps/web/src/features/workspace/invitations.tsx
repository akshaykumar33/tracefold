'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { invitableRoleSchema, roles, type Workspace } from '@tracefold/contracts';
import { useState } from 'react';
import { Button } from '@/components/button';
import { Field } from '@/components/field';
import { Form } from '@/features/account/form';
import { api } from '@/lib/api-client';
import { RoleOptions } from './members';

export function Invitations({ workspace }: { workspace: Workspace }) {
  const queryClient = useQueryClient();
  const [role, setRole] = useState(invitableRoleSchema.enum.developer as string);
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
  const chosen = invitableRoleSchema.parse(role);
  return (
    <div className="grid gap-8">
      <Form
        submit="Send invitation"
        failure="The invitation was not sent"
        success="Invitation sent."
        action={async (value, form) => {
          await api.invite(workspace.id, { email: value('email'), role: chosen });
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
            <RoleOptions includeOwner={false} />
          </select>
        </label>
        <p id="role-summary" className="-mt-3 text-sm text-muted">
          {roles[chosen].summary}.
        </p>
      </Form>
      {invitations.data && invitations.data.length > 0 && (
        <div>
          <h3 className="font-semibold">Waiting for an answer</h3>
          <ul className="mt-2 text-sm">
            {invitations.data.map(({ id, email, role: invited, expires_at }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="font-medium break-all">{email}</p>
                  <p className="text-muted">
                    {roles[invited].label}, until {new Date(expires_at).toLocaleDateString()}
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
