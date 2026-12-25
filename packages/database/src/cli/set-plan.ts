import { parseArgs } from 'node:util';
import { paidPlanIdSchema } from '@tracefold/contracts';
import { createDatabase } from '../client';
import { type PlanChange, setPlan } from '../plans';

const USAGE = `Usage: pnpm plan:set --workspace <id> --plan <${paidPlanIdSchema.options.join('|')}|none> [--seats <n>] [--ends <YYYY-MM-DD>]
The workspace id is on its settings page. The plan lasts through the end of that day, in UTC.`;

function readChange(): PlanChange {
  const option = { type: 'string' } as const;
  const { values } = parseArgs({
    options: { workspace: option, plan: option, seats: option, ends: option },
  });
  const { workspace: workspaceId = '', plan, seats = '1', ends } = values;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(workspaceId)) {
    throw new Error('--workspace must be a workspace id.');
  }
  const paid = paidPlanIdSchema.safeParse(plan);
  if (!paid.success && plan !== 'none') throw new Error('--plan is missing or unknown.');
  const lastDay = ends === undefined ? null : new Date(`${ends}T00:00:00Z`);
  // The second check refuses days that do not exist, such as 30 February.
  if (lastDay && (isNaN(+lastDay) || lastDay.toISOString().slice(0, 10) !== ends)) {
    throw new Error('--ends must be a date such as 2027-03-31.');
  }
  return {
    workspaceId,
    plan: paid.success ? paid.data : null,
    seats: Number(seats),
    endsAt: lastDay && new Date(lastDay.getTime() + 86_400_000),
  };
}

function fail(error: unknown, help = '') {
  console.error(`${error instanceof Error ? error.message : String(error)}${help}`);
  process.exitCode = 1;
}

async function run(change: PlanChange) {
  const url = process.env.DATABASE_OWNER_URL;
  if (!url) return fail(new Error('DATABASE_OWNER_URL is not set. Run `pnpm run setup` first.'));
  const database = createDatabase(url, 1);
  try {
    console.log(`Workspace ${change.workspaceId} now has ${await setPlan(database, change)}.`);
  } catch (error) {
    fail(error);
  } finally {
    await database.$client.end();
  }
}

let change: PlanChange | undefined;
try {
  change = readChange();
} catch (error) {
  fail(error, `\n\n${USAGE}`);
}
if (change) await run(change);
