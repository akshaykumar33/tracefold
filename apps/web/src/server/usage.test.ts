import { randomUUID } from 'node:crypto';
import { usageSchema } from '@tracefold/contracts';
import { expect, it } from 'vitest';
import { POST as cancel } from '@/app/api/v1/analyses/[id]/cancel/route';
import { POST as submit } from '@/app/api/v1/analyses/route';
import { GET as getUsage } from '@/app/api/v1/usage/route';
import { Visitor } from '../../test/visitor';

const body = () => ({
  language: 'python',
  source: `x = "${randomUUID()}"\n`,
  declaration: { kind: 'unknown' },
});
const send = (visitor: Visitor) => visitor.call(submit, { method: 'POST', body: body() });
const usage = async (visitor: Visitor) =>
  usageSchema.parse(await (await visitor.call(getUsage)).json());

it('never lets simultaneous requests pass the limit, and returns cancelled work', async () => {
  const visitor = new Visitor();
  expect((await usage(visitor)).analyses).toEqual({ used: 0, limit: 3 });
  const first = (await (await send(visitor)).json()) as { id: string };
  const replies = await Promise.all([1, 2, 3].map(() => send(visitor)));
  expect(replies.map(({ status }) => status).sort()).toEqual([202, 202, 402]);
  expect((await usage(visitor)).analyses.used).toBe(3);

  await visitor.call(cancel, { method: 'POST', body: {}, params: { id: first.id } });
  expect((await usage(visitor)).analyses.used).toBe(2);
  expect((await send(visitor)).status).toBe(202);
});
