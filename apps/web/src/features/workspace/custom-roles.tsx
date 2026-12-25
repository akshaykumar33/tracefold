'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  type CustomRole,
  type GrantablePermission,
  grantablePermissionSchema,
  type SaveCustomRole,
  type Workspace,
  withPrerequisites,
} from '@tracefold/contracts';
import { useState } from 'react';
import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Field } from '@/components/field';
import { Form } from '@/features/account/form';
import { api } from '@/lib/api-client';
import { listPermissions, permissionLabels, useCustomRoles } from './role-select';

const groups: { title: string; permissions: GrantablePermission[] }[] = [
  {
    title: 'Code and reports',
    permissions: [
      ...(['analysis:read', 'source:read', 'analysis:create', 'source:erase'] as const),
      ...(['refactoring:create', 'refactoring:decide', 'api_key:create'] as const),
    ],
  },
  {
    title: 'Workspace',
    permissions: ['member:read', 'member:manage', 'audit:read', 'workspace:update'],
  },
];

interface RoleFormProps {
  role?: CustomRole;
  save: (role: SaveCustomRole) => Promise<unknown>;
  onDone: () => void;
}

function RoleForm({ role, save, onDone }: RoleFormProps) {
  const [chosen, setChosen] = useState<GrantablePermission[]>(() =>
    grantablePermissionSchema.options.filter((each) => role?.permissions.includes(each)),
  );
  const included = withPrerequisites(chosen);
  const isNeeded = (permission: GrantablePermission) =>
    withPrerequisites(chosen.filter((each) => each !== permission)).includes(permission);
  return (
    <Form
      submit={role ? 'Save role' : 'Create role'}
      variant="secondary"
      failure="The role was not saved"
      action={(value) => save({ name: value('role-name'), permissions: chosen })}
      onDone={onDone}
    >
      <Field
        label="Role name"
        name="role-name"
        defaultValue={role?.name}
        autoComplete="off"
        required
        maxLength={80}
      />
      {groups.map(({ title, permissions }) => (
        <fieldset key={title}>
          <legend className="font-medium">{title}</legend>
          {permissions.map((permission) => {
            const needed = isNeeded(permission);
            return (
              <label key={permission} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5 accent-accent"
                  checked={included.includes(permission)}
                  disabled={needed}
                  onChange={(event) =>
                    setChosen(
                      event.target.checked
                        ? [...chosen, permission]
                        : chosen.filter((each) => each !== permission),
                    )
                  }
                />
                <span>
                  {permissionLabels[permission]}
                  {needed && (
                    <span className="text-muted">
                      {permission === 'member:read' ? ' (always)' : ' (needed by another choice)'}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </fieldset>
      ))}
    </Form>
  );
}

interface RoleRowProps {
  workspace: Workspace;
  role: CustomRole;
  isEditing: boolean;
  setEditing: (isEditing: boolean) => void;
  refresh: () => void;
}

function RoleRow({ workspace, role, isEditing, setEditing, refresh }: RoleRowProps) {
  const { id, name, permissions, members } = role;
  return (
    <li className="border-b border-line py-4 first:pt-0 last:border-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-48 flex-1">
          <p className="font-medium break-words">{name}</p>
          <p className="text-muted">{listPermissions(permissions)}.</p>
          <p className="text-muted">{members === 1 ? '1 member' : `${members} members`}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            aria-label={isEditing ? `Cancel editing ${name}` : `Edit ${name}`}
            aria-expanded={isEditing}
            onClick={() => setEditing(!isEditing)}
          >
            {isEditing ? 'Cancel' : 'Edit'}
          </Button>
          <ConfirmDialog
            trigger="Delete"
            triggerLabel={`Delete ${name}`}
            title={`Delete ${name}?`}
            confirm="Delete role"
            cancel="Keep it"
            failure="The role was not deleted"
            action={() => api.deleteCustomRole(workspace.id, id)}
            onDone={refresh}
          >
            This works once no member or pending invitation has the role.
          </ConfirmDialog>
        </div>
      </div>
      {isEditing && (
        <div className="mt-5">
          <p className="mb-5 text-muted">Changes apply at once to everyone who has this role.</p>
          <RoleForm
            role={role}
            save={(wanted) => api.saveCustomRole(workspace.id, id, wanted)}
            onDone={() => {
              setEditing(false);
              refresh();
            }}
          />
        </div>
      )}
    </li>
  );
}

export function CustomRoles({ workspace }: { workspace: Workspace }) {
  const queryClient = useQueryClient();
  const customRoles = useCustomRoles(workspace.id);
  /** One form at a time: the id of a role, or 'new'. */
  const [open, setOpen] = useState<string | null>(null);
  const refresh = () =>
    [['roles', workspace.id], ['members', workspace.id], ['audit', workspace.id], ['me']].forEach(
      (queryKey) => void queryClient.invalidateQueries({ queryKey }),
    );
  return (
    <div className="grid gap-8 text-sm">
      {customRoles.isError && <p className="text-danger">{customRoles.error.message}</p>}
      {customRoles.data && customRoles.data.length > 0 && (
        <ul aria-label="Your roles">
          {customRoles.data.map((role) => (
            <RoleRow
              key={role.id}
              workspace={workspace}
              role={role}
              isEditing={open === role.id}
              setEditing={(isEditing) => setOpen(isEditing ? role.id : null)}
              refresh={refresh}
            />
          ))}
        </ul>
      )}
      <div className="grid gap-5">
        <Button
          className="justify-self-start"
          aria-expanded={open === 'new'}
          aria-label={open === 'new' ? 'Cancel the new role' : undefined}
          onClick={() => setOpen(open === 'new' ? null : 'new')}
        >
          {open === 'new' ? 'Cancel' : 'New role'}
        </Button>
        {open === 'new' && (
          <RoleForm
            save={(role) => api.createCustomRole(workspace.id, role)}
            onDone={() => {
              setOpen(null);
              refresh();
            }}
          />
        )}
      </div>
    </div>
  );
}
