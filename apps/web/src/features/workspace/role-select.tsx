'use client';

import { useQuery } from '@tanstack/react-query';
import {
  builtInRoleSchema,
  type ChangeRole,
  covers,
  type GrantablePermission,
  type Permission,
  rolePermissions,
  roles,
  type Workspace,
} from '@tracefold/contracts';
import { api } from '@/lib/api-client';

export const permissionLabels: Record<GrantablePermission, string> = {
  'analysis:read': 'Read reports',
  'source:read': 'Read source code',
  'analysis:create': 'Submit code',
  'source:erase': 'Erase source code',
  'refactoring:create': 'Request refactorings',
  'refactoring:decide': 'Accept or reject refactorings',
  'api_key:create': 'Create API keys',
  'member:read': 'See members',
  'member:manage': 'Invite, change and remove members',
  'audit:read': 'See the activity log',
  'workspace:update': 'Rename the workspace',
};

/** In words, for a role that has no summary of its own. */
export const listPermissions = (permissions: readonly Permission[]) =>
  permissions
    .flatMap((permission) => (permission in permissionLabels ? [permission] : []))
    .map((permission) => permissionLabels[permission as GrantablePermission])
    .join(', ');

export const useCustomRoles = (workspaceId: string) =>
  useQuery({ queryKey: ['roles', workspaceId], queryFn: () => api.customRoles(workspaceId) });

/** An option's value: a built-in role, or the id of a custom one. */
export const roleValue = (held: { role: string; custom_role_id: string | null }) =>
  held.custom_role_id ?? held.role;

export function roleFrom(value: string): ChangeRole {
  const builtIn = builtInRoleSchema.safeParse(value);
  return builtIn.success ? { role: builtIn.data } : { role: 'custom', custom_role_id: value };
}

/** Only the roles this person may hand out. The server checks it again. */
export function RoleOptions({
  workspace,
  includeOwner,
}: {
  workspace: Workspace;
  includeOwner: boolean;
}) {
  const custom = useCustomRoles(workspace.id).data ?? [];
  const mine = custom.filter(({ permissions }) => covers(workspace.permissions, permissions));
  return (
    <>
      {builtInRoleSchema.options
        .filter((role) => includeOwner || role !== 'owner')
        .filter((role) => covers(workspace.permissions, rolePermissions[role]))
        .map((role) => (
          <option key={role} value={role}>
            {roles[role].label}
          </option>
        ))}
      {mine.length > 0 && (
        <optgroup label="Your roles">
          {mine.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}
