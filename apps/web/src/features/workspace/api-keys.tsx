'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type ApiKey,
  apiKeyAccessSchema,
  type CreatedApiKey,
  type CreateApiKey,
  type Workspace,
} from '@tracefold/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Field } from '@/components/field';
import { Notice } from '@/components/notice';
import { Form } from '@/features/account/form';
import { can } from '@/features/account/queries';
import { Section } from '@/features/account/signed-in';
import { api } from '@/lib/api-client';

const accessLabels = { read: 'Read reports and code', write: 'Read, submit, refactor and erase' };
const lifetimes = [30, 90, 365] as const;
const date = (moment: string) => new Date(moment).toLocaleDateString();

const selectClass =
  'mt-1.5 block min-h-11 w-full rounded-md border border-line-strong bg-surface px-2 text-base';

/** The key is only in memory here. Leaving the page loses it for good. */
function NewKey({ created }: { created: CreatedApiKey }) {
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(created.token);
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  }
  return (
    <Notice title={`Copy the key for ${created.name} now`}>
      <p>It is shown only once. Store it like a password.</p>
      <code className="mt-3 block font-mono text-xs break-all text-ink select-all">
        {created.token}
      </code>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={() => void copy()}>Copy key</Button>
        <span role="status">
          {copied === 'yes' && 'Copied.'}
          {copied === 'failed' && 'Could not copy. Select the key and copy it yourself.'}
        </span>
      </div>
    </Notice>
  );
}

interface KeyRowProps {
  apiKey: ApiKey;
  workspaceId: string;
  onRevoked: () => void;
}

function KeyRow({ apiKey, workspaceId, onRevoked }: KeyRowProps) {
  const { id, name, access, hint, created_by, expires_at, last_used_at } = apiKey;
  const isExpired = new Date(expires_at) <= new Date();
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-line py-4 first:pt-0 last:border-0">
      <div className="min-w-48 flex-1">
        <p className="font-medium break-words">
          {name} <span className="font-mono text-xs font-normal text-muted">ends in {hint}</span>
        </p>
        <p className="text-muted">
          {accessLabels[access]}. Made by {created_by}.
        </p>
        <p className="text-muted">
          {isExpired ? 'Expired on' : 'Expires on'} {date(expires_at)}.{' '}
          {last_used_at ? `Last used on ${date(last_used_at)}.` : 'Never used.'}
        </p>
      </div>
      <ConfirmDialog
        trigger="Revoke"
        triggerLabel={`Revoke ${name}`}
        title={`Revoke ${name}?`}
        confirm="Revoke key"
        cancel="Keep it"
        failure="The key was not revoked"
        action={() => api.revokeApiKey(workspaceId, id)}
        onDone={onRevoked}
      >
        Programs that use this key stop working at once. It cannot be undone.
      </ConfirmDialog>
    </li>
  );
}

export function ApiKeys({ workspace }: { workspace: Workspace }) {
  const queryClient = useQueryClient();
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const keys = useQuery({
    queryKey: ['api-keys', workspace.id],
    queryFn: () => api.apiKeys(workspace.id),
  });
  const refresh = () =>
    ['api-keys', 'audit'].forEach(
      (key) => void queryClient.invalidateQueries({ queryKey: [key, workspace.id] }),
    );
  const canCreate = can(workspace, 'api_key:create');
  if (!canCreate && !keys.data?.length) return null;
  return (
    <Section
      title="API keys"
      description={
        <>
          For scripts and other programs. A key works in this workspace only and never does more
          than your role allows.{' '}
          <Link href="/docs/api" className="link">
            Read the API guide
          </Link>
        </>
      }
    >
      <div className="grid gap-8 text-sm">
        {canCreate && (
          <Form
            submit="Create key"
            failure="The key was not created"
            action={async (value, form) => {
              const key = await api.createApiKey(workspace.id, {
                name: value('key-name'),
                access: apiKeyAccessSchema.parse(value('access')),
                expires_in_days: Number(value('days')) as CreateApiKey['expires_in_days'],
              });
              form.reset();
              setCreated(key);
            }}
            onDone={refresh}
          >
            <Field
              label="Key name"
              name="key-name"
              hint="Where you will use it, such as Build server."
              autoComplete="off"
              required
              maxLength={80}
            />
            <label className="block font-medium">
              Access
              <select name="access" defaultValue="read" className={selectClass}>
                {apiKeyAccessSchema.options.map((access) => (
                  <option key={access} value={access}>
                    {accessLabels[access]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-medium">
              Expires after
              <select name="days" defaultValue={90} className={selectClass}>
                {lifetimes.map((days) => (
                  <option key={days} value={days}>
                    {days} days
                  </option>
                ))}
              </select>
            </label>
          </Form>
        )}
        {created && <NewKey key={created.id} created={created} />}
        {keys.isError && <p className="text-danger">{keys.error.message}</p>}
        {keys.data && keys.data.length > 0 && (
          <ul aria-label="API keys">
            {keys.data.map((apiKey) => (
              <KeyRow
                key={apiKey.id}
                apiKey={apiKey}
                workspaceId={workspace.id}
                onRevoked={() => {
                  if (created?.id === apiKey.id) setCreated(null);
                  refresh();
                }}
              />
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}
