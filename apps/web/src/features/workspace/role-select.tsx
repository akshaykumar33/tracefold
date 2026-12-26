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
import { Select } from '@/components/select';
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

interface RoleSelectProps {
  workspace: Workspace;
  label: string;
  hideLabel?: boolean;
  includeOwner?: boolean;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  describedBy?: string;
  className?: string;
}

/** Only the roles this person may hand out. The server checks it again. */
export function RoleSelect({ workspace, includeOwner = false, ...select }: RoleSelectProps) {
  const custom = useCustomRoles(workspace.id).data ?? [];
  const mine = custom.filter(({ permissions }) => covers(workspace.permissions, permissions));
  const builtIn = builtInRoleSchema.options
    .filter((role) => includeOwner || role !== 'owner')
    .filter((role) => covers(workspace.permissions, rolePermissions[role]));
  return (
    <Select
      {...select}
      options={builtIn.map((role) => ({
        value: role as string,
        label: roles[role].label,
        hint: roles[role].summary,
      }))}
      more={{
        label: 'Your roles',
        options: mine.map(({ id, name }) => ({ value: id, label: name })),
      }}
    />
  );
}
