'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { covers, type Member, type Workspace } from '@tracefold/contracts';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { can } from '@/features/account/queries';
import { api } from '@/lib/api-client';
import { leaveTo } from '@/lib/next-path';
import { roleFrom, RoleOptions, roleValue } from './role-select';

interface RowProps {
  workspace: Workspace;
  member: Member;
  isSelf: boolean;
}

function MemberRow({ workspace, member, isSelf }: RowProps) {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all(
      [
        ['members', workspace.id],
        ['audit', workspace.id],
        ['usage', workspace.id],
        ['roles', workspace.id],
        ['me'],
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
  const change = useMutation({
    mutationFn: (value: string) => api.changeRole(workspace.id, member.user_id, roleFrom(value)),
    onSettled: refresh,
  });
  const mayEdit =
    can(workspace, 'member:manage') && covers(workspace.permissions, member.permissions);
  const isOrganization = workspace.kind === 'organization';
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line py-4 first:pt-0 last:border-0">
      <div className="min-w-48 flex-1 text-sm">
        <p className="font-medium">
          {member.name}
          {isSelf && ' (you)'}
        </p>
        <p className="break-all text-muted">{member.email}</p>
        {change.isError && (
          <p role="alert" className="mt-1 text-danger">
            {change.error.message}
          </p>
        )}
      </div>
      {mayEdit && isOrganization ? (
        <select
          aria-label={`Role of ${member.name}`}
          value={change.isPending ? change.variables : roleValue(member)}
          disabled={change.isPending}
          onChange={(event) => change.mutate(event.target.value)}
          className="min-h-11 rounded-md border border-line-strong bg-surface px-2 text-sm"
        >
          <RoleOptions workspace={workspace} includeOwner />
        </select>
      ) : (
        <p className="text-sm">{member.role_name}</p>
      )}
      {isOrganization && (isSelf || mayEdit) && (
        <ConfirmDialog
          trigger={isSelf ? 'Leave' : 'Remove'}
          triggerLabel={isSelf ? `Leave ${workspace.name}` : `Remove ${member.name}`}
          title={isSelf ? `Leave ${workspace.name}?` : `Remove ${member.name}?`}
          confirm={isSelf ? 'Leave workspace' : 'Remove member'}
          cancel={isSelf ? 'Stay' : 'Keep them'}
          failure={isSelf ? 'You are still a member' : 'They were not removed'}
          action={() => api.removeMember(workspace.id, member.user_id)}
          onDone={() => (isSelf ? leaveTo('/analyses') : void refresh())}
        >
          {isSelf
            ? 'You lose access to its reports at once. Coming back needs a new invitation.'
            : 'They lose access at once. Reports they made stay in the workspace.'}
        </ConfirmDialog>
      )}
    </li>
  );
}

export function Members({ workspace, userId }: { workspace: Workspace; userId: string }) {
  const members = useQuery({
    queryKey: ['members', workspace.id],
    queryFn: () => api.members(workspace.id),
  });
  if (members.isError) return <p className="text-sm text-danger">{members.error.message}</p>;
  if (!members.data) return <p className="text-sm text-muted">Loading</p>;
  return (
    <ul>
      {members.data.map((member) => (
        <MemberRow
          key={member.user_id}
          workspace={workspace}
          member={member}
          isSelf={member.user_id === userId}
        />
      ))}
    </ul>
  );
}
