'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { type AuditEvent, type BuiltInRole, roles } from '@tracefold/contracts';
import { Button } from '@/components/button';
import { api } from '@/lib/api-client';

/** A custom role is recorded by its name, which is never that of a built-in one. */
const roleLabel = (role: string | undefined) => roles[role as BuiltInRole]?.label ?? role;

function describe({ action, details }: AuditEvent): string {
  switch (action) {
    case 'workspace.created':
      return `created the workspace ${details.name}`;
    case 'workspace.renamed':
      return `renamed the workspace from ${details.from} to ${details.to}`;
    case 'invitation.created':
      return `invited ${details.email} as ${roleLabel(details.role)}`;
    case 'invitation.revoked':
      return `withdrew the invitation for ${details.email}`;
    case 'member.joined':
      return `joined as ${roleLabel(details.role)}`;
    case 'member.role_changed':
      return `changed ${details.member} from ${roleLabel(details.from)} to ${roleLabel(details.to)}`;
    case 'member.removed':
      return `removed ${details.member}`;
    case 'member.left':
      return 'left the workspace';
    case 'source.erased':
      return 'erased the source of a report';
    case 'plan.changed':
      return `changed the plan to ${details.plan}`;
    case 'api_key.created':
      return `created the API key ${details.name}`;
    case 'api_key.revoked':
      return `revoked the API key ${details.name}`;
    case 'role.created':
      return `created the role ${details.role}`;
    case 'role.changed':
      return `changed the role ${details.role}`;
    case 'role.deleted':
      return `deleted the role ${details.role}`;
  }
}

export function Activity({ workspaceId }: { workspaceId: string }) {
  const events = useInfiniteQuery({
    queryKey: ['audit', workspaceId],
    queryFn: ({ pageParam }) => api.auditEvents(workspaceId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next_cursor,
    staleTime: 0,
  });
  if (events.isError) return <p className="text-sm text-danger">{events.error.message}</p>;
  if (!events.data) return <p className="text-sm text-muted">Loading</p>;
  const all = events.data.pages.flatMap(({ data }) => data);
  if (all.length === 0) return <p className="text-sm text-muted">Nothing has been recorded yet.</p>;
  return (
    <div className="grid gap-5">
      <ol className="grid gap-3 text-sm">
        {all.map((event) => (
          <li key={event.id}>
            <span className="font-medium">
              {event.actor ?? (event.action === 'plan.changed' ? 'Tracefold' : 'A deleted account')}
            </span>{' '}
            {describe(event)}
            <time dateTime={event.created_at} className="block text-muted">
              {new Date(event.created_at).toLocaleString()}
            </time>
          </li>
        ))}
      </ol>
      {events.hasNextPage && (
        <Button
          className="justify-self-start"
          disabled={events.isFetchingNextPage}
          onClick={() => void events.fetchNextPage()}
        >
          Show older
        </Button>
      )}
    </div>
  );
}
