'use client';

import { useQuery } from '@tanstack/react-query';
import type { Permission, Workspace } from '@tracefold/contracts';
import { api } from '@/lib/api-client';

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: api.me });

export function useActiveWorkspace(): Workspace | undefined {
  const { data: me } = useMe();
  return me?.workspaces.find(({ id }) => id === me.active_workspace_id);
}

export const can = (workspace: Workspace, permission: Permission): boolean =>
  workspace.permissions.includes(permission);
