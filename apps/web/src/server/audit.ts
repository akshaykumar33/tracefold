import 'server-only';
import type { AuditAction, AuditEventList, PageQuery } from '@tracefold/contracts';
import { auditEvents, type Transaction, users, withWorkspace } from '@tracefold/database';
import { and, desc, eq, sql } from 'drizzle-orm';
import { database } from './database';

interface Event {
  workspaceId: string;
  actorId: string;
  action: AuditAction;
  details?: Record<string, string>;
}

/** Written in the same transaction as the change, so neither exists alone. */
export async function recordEvent(tx: Transaction, event: Event): Promise<void> {
  await tx.insert(auditEvents).values(event);
}

export function listEvents(
  workspaceId: string,
  { limit, cursor }: PageQuery,
): Promise<AuditEventList> {
  return withWorkspace(database(), workspaceId, async (tx) => {
    const rows = await tx
      .select({ event: auditEvents, actor: users.name })
      .from(auditEvents)
      .leftJoin(users, eq(users.id, auditEvents.actorId))
      .where(
        and(
          eq(auditEvents.workspaceId, workspaceId),
          cursor
            ? sql`(${auditEvents.createdAt}, ${auditEvents.id}) <
                (select created_at, id from audit_events where id = ${cursor})`
            : undefined,
        ),
      )
      .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
      .limit(limit + 1);
    const data = rows.slice(0, limit).map(({ event, actor }) => ({
      id: event.id,
      action: event.action,
      actor,
      details: event.details,
      created_at: event.createdAt.toISOString(),
    }));
    return { data, next_cursor: rows.length > limit ? (data.at(-1)?.id ?? null) : null };
  });
}
