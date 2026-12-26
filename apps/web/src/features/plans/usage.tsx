'use client';

import { useQuery } from '@tanstack/react-query';
import type { Usage } from '@tracefold/contracts';
import Link from 'next/link';
import { useMe } from '@/features/account/queries';
import { api, RequestError } from '@/lib/api-client';

function useUsage() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ['usage', me?.active_workspace_id],
    queryFn: api.usage,
    enabled: me !== undefined,
    staleTime: 0,
  });
}

/** Allowances return at midnight UTC, so the date is the UTC one. */
const utcDate = (moment: string) =>
  new Date(moment).toLocaleDateString('en', { day: 'numeric', month: 'long', timeZone: 'UTC' });

const PlansLink = () => (
  <Link href="/pricing" className="link">
    Compare plans
  </Link>
);

/** Goes inside an error notice, and shows only when the plan is the reason. */
export const SeePlans = ({ after }: { after: Error }) =>
  after instanceof RequestError &&
  after.code === 'plan_limit_reached' && (
    <p className="mt-2">
      <PlansLink />
    </p>
  );

/** Says nothing if usage cannot be read: submitting does not depend on it. */
export function AnalysesLeft() {
  const { data: usage } = useUsage();
  if (!usage) return null;
  const { plan, analyses, period } = usage;
  const left = Math.max(0, analyses.limit - analyses.used);
  const unit = plan.id === 'guest' ? 'today' : 'this month';
  return (
    <p className="mt-4 text-sm text-muted">
      {plan.id === 'ended'
        ? 'The trial of this workspace has ended. '
        : `${left} of ${analyses.limit} analyses left ${unit}. `}
      {left === 0 && plan.id !== 'ended' && `More from ${utcDate(period.end)}. `}
      {left === 0 && <PlansLink />}
    </p>
  );
}

const meters = [
  { key: 'analyses', label: 'Analyses' },
  { key: 'refactorings', label: 'Refactorings' },
  { key: 'seats', label: 'Seats' },
] as const;

function summary({ plan, trial_ends_at, period }: Usage): string {
  if (plan.id === 'ended') {
    return 'Reports stay readable, but new analyses and refactorings need a plan.';
  }
  const renews = `Analyses and refactorings start again on ${utcDate(period.end)}.`;
  return trial_ends_at ? `Ends on ${utcDate(trial_ends_at)}. ${renews}` : renews;
}

export function PlanUsage({ workspaceId }: { workspaceId: string }) {
  const { data: usage, error } = useUsage();
  if (error) return <p className="text-sm text-danger">{error.message}</p>;
  if (!usage) return <p className="text-sm text-muted">Loading</p>;
  return (
    <div className="grid gap-5 text-sm">
      <div>
        <p className="text-base font-semibold">{usage.plan.name}</p>
        <p className="mt-1 text-muted">{summary(usage)}</p>
      </div>
      <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-3">
        {meters.map(({ key, label }) => (
          <div key={key}>
            <dt className="text-muted">{label}</dt>
            <dd className="mt-0.5 tabular-nums">
              <span className="figure text-xl">{usage[key].used}</span> of {usage[key].limit}
              <span aria-hidden className="mt-2 block h-1.5 overflow-clip rounded-full bg-sunken">
                <span
                  className="block h-full rounded-full bg-accent"
                  style={{
                    width: `${Math.min(1, usage[key].used / Math.max(1, usage[key].limit)) * 100}%`,
                  }}
                />
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-muted">
        Workspace ID <span className="font-mono text-xs break-all text-ink">{workspaceId}</span>
      </p>
      <p>
        <PlansLink />
      </p>
    </div>
  );
}
