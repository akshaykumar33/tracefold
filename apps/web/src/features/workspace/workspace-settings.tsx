'use client';

import { useQueryClient } from '@tanstack/react-query';
import type { Workspace } from '@tracefold/contracts';
import Link from 'next/link';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Field } from '@/components/field';
import { Form } from '@/features/account/form';
import { can } from '@/features/account/queries';
import { Section, SignedIn, type SignedInMe } from '@/features/account/signed-in';
import { PlanUsage } from '@/features/plans/usage';
import { api } from '@/lib/api-client';
import { leaveTo } from '@/lib/next-path';
import { Activity } from './activity';
import { ApiKeys } from './api-keys';
import { CustomRoles } from './custom-roles';
import { Invitations } from './invitations';
import { Members } from './members';

function Settings({ workspace, me }: { workspace: Workspace; me: SignedInMe }) {
  const queryClient = useQueryClient();
  const isOrganization = workspace.kind === 'organization';
  const refresh = () =>
    [['me'], ['audit', workspace.id]].forEach(
      (queryKey) => void queryClient.invalidateQueries({ queryKey }),
    );
  return (
    <>
      <Section title="Name">
        {can(workspace, 'workspace:update') ? (
          <Form
            submit="Save name"
            variant="secondary"
            failure="The name was not saved"
            success="Saved."
            action={(value) => api.renameWorkspace(workspace.id, value('name'))}
            onDone={refresh}
          >
            <Field
              label="Workspace name"
              name="name"
              defaultValue={workspace.name}
              required
              maxLength={80}
            />
          </Form>
        ) : (
          <p>{workspace.name}</p>
        )}
      </Section>
      <Section title="Plan" description="What everyone in this workspace shares.">
        <PlanUsage workspaceId={workspace.id} />
      </Section>
      <Section
        title="Members"
        description={
          !isOrganization && (
            <>
              Your personal workspace is only for you.{' '}
              <Link href="/workspace/new" className="link">
                Create an organization
              </Link>{' '}
              to work with others.
            </>
          )
        }
      >
        <Members workspace={workspace} userId={me.user.id} />
      </Section>
      {isOrganization && can(workspace, 'member:manage') && (
        <Section title="Invite someone" description="They get an email with a link for 7 days.">
          <Invitations workspace={workspace} />
        </Section>
      )}
      {isOrganization && can(workspace, 'role:manage') && (
        <Section
          title="Custom roles"
          description="For when none of the built-in roles fits. Only owners and administrators can define them."
        >
          <CustomRoles workspace={workspace} />
        </Section>
      )}
      <ApiKeys workspace={workspace} />
      {can(workspace, 'audit:read') && (
        <Section title="Activity" description="Changes to members, settings and source code.">
          <Activity workspaceId={workspace.id} />
        </Section>
      )}
      {isOrganization && can(workspace, 'workspace:delete') && (
        <Section title="Delete workspace">
          <ConfirmDialog
            trigger="Delete workspace"
            title={`Delete ${workspace.name}?`}
            confirm="Delete workspace"
            cancel="Keep it"
            failure="The workspace was not deleted"
            action={() => api.deleteWorkspace(workspace.id)}
            onDone={() => leaveTo('/analyses')}
          >
            This removes every report, all code and the activity log, for every member. It cannot be
            undone.
          </ConfirmDialog>
        </Section>
      )}
    </>
  );
}

export const WorkspaceSettings = () => (
  <SignedIn title="Workspace">
    {(me) => {
      const active = me.workspaces.find(({ id }) => id === me.active_workspace_id);
      return active && <Settings key={active.id} workspace={active} me={me} />;
    }}
  </SignedIn>
);

export const NewWorkspace = () => (
  <SignedIn title="New organization">
    {() => (
      <div className="max-w-md">
        <p className="mb-6 text-muted">
          A shared place for reports. You choose what each member can see and do.
        </p>
        <Form
          submit="Create organization"
          failure="The organization was not created"
          action={async (value) => {
            const { id } = await api.createWorkspace(value('name'));
            await api.selectWorkspace(id);
          }}
          onDone={() => leaveTo('/workspace')}
        >
          <Field label="Name" name="name" autoComplete="organization" required maxLength={80} />
        </Form>
      </div>
    )}
  </SignedIn>
);
