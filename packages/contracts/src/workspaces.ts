import { z } from 'zod';

const id = z.uuid();
const timestamp = z.iso.datetime();

export const builtInRoleSchema = z.enum([
  'owner',
  'admin',
  'billing_manager',
  'developer',
  'reviewer',
  'viewer',
]);
export type BuiltInRole = z.infer<typeof builtInRoleSchema>;

/** `custom` stands for a role that the workspace defined itself. */
export const workspaceRoleSchema = z.enum([...builtInRoleSchema.options, 'custom']);
export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>;

export const permissionSchema = z.enum([
  'analysis:read',
  'analysis:create',
  'source:read',
  'source:erase',
  'refactoring:create',
  'refactoring:decide',
  'member:read',
  'member:manage',
  'audit:read',
  'workspace:update',
  'workspace:delete',
  'api_key:create',
  'role:manage',
]);
export type Permission = z.infer<typeof permissionSchema>;

const reviewer: Permission[] = [
  'analysis:read',
  'source:read',
  'refactoring:decide',
  'member:read',
];
const contributor: Permission[] = [
  ...reviewer,
  'analysis:create',
  'source:erase',
  'refactoring:create',
];
const developer: Permission[] = [...contributor, 'api_key:create'];
const admin: Permission[] = [
  ...developer,
  'member:manage',
  'audit:read',
  'workspace:update',
  'role:manage',
];

/** The one definition of what each role may do. The server enforces it. */
export const rolePermissions: Record<BuiltInRole, readonly Permission[]> = {
  owner: [...admin, 'workspace:delete'],
  admin,
  billing_manager: ['member:read'],
  developer,
  reviewer,
  viewer: ['analysis:read', 'member:read'],
};

/** Whether someone with `held` may hand out `given`. Nobody can give more than they have. */
export const covers = (held: readonly Permission[], given: readonly Permission[]): boolean =>
  given.every((permission) => held.includes(permission));

/**
 * What a custom role can allow. Deleting the workspace stays with owners, and
 * defining roles with owners and administrators, who hold all of these.
 */
export const grantablePermissionSchema = permissionSchema.exclude([
  'workspace:delete',
  'role:manage',
]);
export type GrantablePermission = z.infer<typeof grantablePermissionSchema>;

/** A permission that is useless, or misleading, without another. */
const prerequisites: Partial<Record<GrantablePermission, GrantablePermission[]>> = {
  'analysis:create': ['analysis:read'],
  'source:read': ['analysis:read'],
  'source:erase': ['analysis:read'],
  'refactoring:create': ['analysis:read', 'source:read'],
  'refactoring:decide': ['analysis:read', 'source:read'],
  'api_key:create': ['analysis:read'],
};

/** Adds what the chosen permissions need. Every member can see the others. */
export function withPrerequisites(chosen: readonly GrantablePermission[]): GrantablePermission[] {
  const all = new Set<GrantablePermission>(['member:read']);
  for (const permission of chosen) {
    for (const each of [permission, ...(prerequisites[permission] ?? [])]) all.add(each);
  }
  return grantablePermissionSchema.options.filter((permission) => all.has(permission));
}

/** A visitor without an account works alone, so managing members does not apply. */
export const guestPermissions: readonly Permission[] = contributor;

export const apiKeyAccessSchema = z.enum(['read', 'write']);
export type ApiKeyAccess = z.infer<typeof apiKeyAccessSchema>;

/**
 * The most a key can do. What its creator may do at that moment limits it
 * further. No key can manage members, settings or other keys.
 */
export const apiKeyPermissions: Record<ApiKeyAccess, readonly Permission[]> = {
  read: ['analysis:read', 'source:read', 'member:read'],
  write: contributor,
};

export const roles: Record<BuiltInRole, { label: string; summary: string }> = {
  owner: { label: 'Owner', summary: 'Everything, including deleting the workspace' },
  admin: { label: 'Administrator', summary: 'Manage members and all work' },
  billing_manager: { label: 'Billing manager', summary: 'See members, but no code or reports' },
  developer: { label: 'Developer', summary: 'Submit code, refactor and erase source' },
  reviewer: { label: 'Reviewer', summary: 'Read code and reports, and decide on refactorings' },
  viewer: { label: 'Viewer', summary: 'Read reports, but not source code' },
};

export const workspaceNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(80, 'Use at most 80 characters.');

/** The role someone has, in a reply. */
const heldRole = {
  role: workspaceRoleSchema,
  /** Set when `role` is `custom`. */
  custom_role_id: id.nullable(),
  /** To show to people. */
  role_name: z.string(),
  permissions: z.array(permissionSchema),
};

/** The role to give someone, in a request. */
const givenRole = {
  role: workspaceRoleSchema,
  custom_role_id: id.optional(),
};
const namesOneRole = ({
  role,
  custom_role_id,
}: {
  role: WorkspaceRole;
  custom_role_id?: string | undefined;
}) => (role === 'custom') === (custom_role_id !== undefined);
const roleIssue = {
  path: ['custom_role_id'],
  message: 'Send custom_role_id together with the role "custom", and only then.',
};

const isBuiltInName = (name: string) =>
  [...builtInRoleSchema.options, 'custom', ...Object.values(roles).map(({ label }) => label)].some(
    (taken) => taken.toLowerCase() === name.toLowerCase(),
  );

export const saveCustomRoleSchema = z.strictObject({
  name: workspaceNameSchema.refine((name) => !isBuiltInName(name), 'This is a built-in role.'),
  /** What these need is added to them. */
  permissions: z.array(grantablePermissionSchema).max(20).transform(withPrerequisites),
});
export type SaveCustomRole = z.input<typeof saveCustomRoleSchema>;

export const customRoleSchema = z.object({
  id,
  name: z.string(),
  permissions: z.array(permissionSchema),
  members: z.int(),
});
export type CustomRole = z.infer<typeof customRoleSchema>;
export const customRoleListSchema = z.object({ data: z.array(customRoleSchema) });

export const workspaceSchema = z.object({
  id,
  name: z.string(),
  kind: z.enum(['personal', 'organization']),
  ...heldRole,
});
export type Workspace = z.infer<typeof workspaceSchema>;

/** The signed-in person. `user` is null for an anonymous visitor. */
export const meSchema = z.object({
  user: z
    .object({
      id,
      name: z.string(),
      email: z.string(),
      two_factor_enabled: z.boolean(),
    })
    .nullable(),
  workspaces: z.array(workspaceSchema),
  active_workspace_id: id.nullable(),
});
export type Me = z.infer<typeof meSchema>;

export const saveWorkspaceSchema = z.strictObject({ name: workspaceNameSchema });

export const memberSchema = z.object({
  user_id: id,
  name: z.string(),
  email: z.string(),
  ...heldRole,
  joined_at: timestamp,
});
export type Member = z.infer<typeof memberSchema>;
export const memberListSchema = z.object({ data: z.array(memberSchema) });

export const changeRoleSchema = z.strictObject(givenRole).refine(namesOneRole, roleIssue);
export type ChangeRole = z.input<typeof changeRoleSchema>;

export const invitableRoleSchema = workspaceRoleSchema.exclude(['owner']);
export const createInvitationSchema = z
  .strictObject({
    ...givenRole,
    email: z.email('Enter an email address.').max(254).toLowerCase(),
    role: invitableRoleSchema,
  })
  .refine(namesOneRole, roleIssue);
export type CreateInvitation = z.infer<typeof createInvitationSchema>;

export const invitationSchema = z.object({
  id,
  email: z.string(),
  role: invitableRoleSchema,
  role_name: z.string(),
  created_at: timestamp,
  expires_at: timestamp,
});
export type Invitation = z.infer<typeof invitationSchema>;
export const invitationListSchema = z.object({ data: z.array(invitationSchema) });

/** The token is sent in the body, because URLs end up in logs. */
export const invitationTokenSchema = z.strictObject({
  token: z.string().regex(/^[\w-]{64}$/, 'This invitation link is incomplete.'),
});
export const invitationPreviewSchema = z.object({
  workspace_name: z.string(),
  email: z.string(),
  role: invitableRoleSchema,
  role_name: z.string(),
  permissions: z.array(permissionSchema),
});
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;

export const acceptedInvitationSchema = z.object({ workspace_id: id });

export const apiKeyDaysSchema = z.union([z.literal(30), z.literal(90), z.literal(365)]);

export const createApiKeySchema = z.strictObject({
  name: workspaceNameSchema,
  access: apiKeyAccessSchema,
  expires_in_days: apiKeyDaysSchema.default(90),
});
export type CreateApiKey = z.infer<typeof createApiKeySchema>;

export const apiKeySchema = z.object({
  id,
  name: z.string(),
  access: apiKeyAccessSchema,
  /** The last characters, to tell keys apart. */
  hint: z.string(),
  created_by: z.string(),
  created_at: timestamp,
  expires_at: timestamp,
  /** Accurate to a few minutes. Null if the key was never used. */
  last_used_at: timestamp.nullable(),
});
export type ApiKey = z.infer<typeof apiKeySchema>;
export const apiKeyListSchema = z.object({ data: z.array(apiKeySchema) });

/** The only reply that contains the key itself. */
export const createdApiKeySchema = apiKeySchema.extend({ token: z.string() });
export type CreatedApiKey = z.infer<typeof createdApiKeySchema>;

export const auditActionSchema = z.enum([
  'workspace.created',
  'workspace.renamed',
  'invitation.created',
  'invitation.revoked',
  'member.joined',
  'member.role_changed',
  'member.removed',
  'member.left',
  'source.erased',
  'plan.changed',
  'api_key.created',
  'api_key.revoked',
  'role.created',
  'role.changed',
  'role.deleted',
]);
export type AuditAction = z.infer<typeof auditActionSchema>;

export const auditEventSchema = z.object({
  id,
  action: auditActionSchema,
  /** Null once the person's account is deleted, or when Tracefold did it. */
  actor: z.string().nullable(),
  details: z.record(z.string(), z.string()),
  created_at: timestamp,
});
export type AuditEvent = z.infer<typeof auditEventSchema>;

export const auditEventListSchema = z.object({
  data: z.array(auditEventSchema),
  next_cursor: id.nullable(),
});
export type AuditEventList = z.infer<typeof auditEventListSchema>;
