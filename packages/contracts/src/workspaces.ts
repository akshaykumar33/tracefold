import { z } from 'zod';

const id = z.uuid();
const timestamp = z.iso.datetime();

export const workspaceRoleSchema = z.enum([
  'owner',
  'admin',
  'billing_manager',
  'developer',
  'reviewer',
  'viewer',
]);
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
]);
export type Permission = z.infer<typeof permissionSchema>;

const reviewer: Permission[] = [
  'analysis:read',
  'source:read',
  'refactoring:decide',
  'member:read',
];
const developer: Permission[] = [
  ...reviewer,
  'analysis:create',
  'source:erase',
  'refactoring:create',
];
const admin: Permission[] = [...developer, 'member:manage', 'audit:read', 'workspace:update'];

/** The one definition of what each role may do. The server enforces it. */
export const rolePermissions: Record<WorkspaceRole, readonly Permission[]> = {
  owner: [...admin, 'workspace:delete'],
  admin,
  billing_manager: ['member:read'],
  developer,
  reviewer,
  viewer: ['analysis:read', 'member:read'],
};

/** A visitor without an account works alone, so managing members does not apply. */
export const guestPermissions: readonly Permission[] = developer;

export const roles: Record<WorkspaceRole, { label: string; summary: string }> = {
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

export const workspaceSchema = z.object({
  id,
  name: z.string(),
  kind: z.enum(['personal', 'organization']),
  role: workspaceRoleSchema,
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
  role: workspaceRoleSchema,
  joined_at: timestamp,
});
export type Member = z.infer<typeof memberSchema>;
export const memberListSchema = z.object({ data: z.array(memberSchema) });

export const changeRoleSchema = z.strictObject({ role: workspaceRoleSchema });

export const invitableRoleSchema = workspaceRoleSchema.exclude(['owner']);
export const createInvitationSchema = z.strictObject({
  email: z.email('Enter an email address.').max(254).toLowerCase(),
  role: invitableRoleSchema,
});
export type CreateInvitation = z.infer<typeof createInvitationSchema>;

export const invitationSchema = z.object({
  id,
  email: z.string(),
  role: invitableRoleSchema,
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
});
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;

export const acceptedInvitationSchema = z.object({ workspace_id: id });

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
