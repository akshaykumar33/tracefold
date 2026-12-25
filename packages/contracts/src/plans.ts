import { z } from 'zod';

/** What is counted. Each is also a kind of job. */
export type Meter = 'analysis' | 'refactoring';

export const paidPlanIdSchema = z.enum(['pro', 'team', 'business']);
export type PaidPlanId = z.infer<typeof paidPlanIdSchema>;

interface Allowance {
  name: string;
  /** Per seat, for plans that are sold by the seat. */
  analyses: number;
  refactorings: number;
}

export interface PaidPlan extends Allowance {
  id: PaidPlanId;
  /** Subscriptions keep the version they started with when terms change. */
  version: number;
  for: 'personal' | 'organization';
  monthlyPrice: { currency: 'INR'; minorUnits: number };
  minSeats: number;
}

/** To change a plan, add an entry with the next version. Never edit one in use. */
export const paidPlans: readonly PaidPlan[] = [
  {
    id: 'pro',
    version: 1,
    name: 'Pro',
    for: 'personal',
    monthlyPrice: { currency: 'INR', minorUnits: 599_00 },
    minSeats: 1,
    analyses: 300,
    refactorings: 50,
  },
  {
    id: 'team',
    version: 1,
    name: 'Team',
    for: 'organization',
    monthlyPrice: { currency: 'INR', minorUnits: 999_00 },
    minSeats: 3,
    analyses: 500,
    refactorings: 100,
  },
  {
    id: 'business',
    version: 1,
    name: 'Business',
    for: 'organization',
    monthlyPrice: { currency: 'INR', minorUnits: 1_999_00 },
    minSeats: 10,
    analyses: 1_000,
    refactorings: 200,
  },
];

export const TRIAL_DAYS = 14;

/** What applies without a subscription. */
export const includedPlans = {
  guest: { name: 'No account', analyses: 3, refactorings: 1 },
  free: { name: 'Free', analyses: 20, refactorings: 3 },
  trial: { name: 'Trial', analyses: 50, refactorings: 10 },
  ended: { name: 'Trial ended', analyses: 0, refactorings: 0 },
} as const satisfies Record<string, Allowance>;
export const TRIAL_SEATS = 3;

export type PlanId = PaidPlanId | keyof typeof includedPlans;

export function currentPlan(id: PaidPlanId): PaidPlan {
  const [newest] = paidPlans.filter((plan) => plan.id === id).sort((a, b) => b.version - a.version);
  if (!newest) throw new Error(`There is no plan called ${id}.`);
  return newest;
}

export interface Subscription {
  plan: PaidPlanId;
  planVersion: number;
  seats: number;
  /** Null while it renews. */
  endsAt: Date | null;
}

export interface Entitlements {
  plan: { id: PlanId; name: string };
  limits: Record<Meter, number>;
  seats: number;
  period: { start: Date; end: Date };
  trialEndsAt: Date | null;
}

/** Calendar periods in UTC, so everyone can tell when an allowance returns. */
function periodAround(now: Date, unit: 'day' | 'month'): Entitlements['period'] {
  const [year, month, day] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()];
  return unit === 'day'
    ? { start: new Date(Date.UTC(year, month, day)), end: new Date(Date.UTC(year, month, day + 1)) }
    : { start: new Date(Date.UTC(year, month)), end: new Date(Date.UTC(year, month + 1)) };
}

/** The one place that decides what a workspace may use. */
export function resolveEntitlements(
  workspace: { kind: 'guest' | 'personal' | 'organization'; createdAt: Date },
  subscription: Subscription | null,
  now: Date,
): Entitlements {
  const period = periodAround(now, workspace.kind === 'guest' ? 'day' : 'month');
  const include = (id: keyof typeof includedPlans, seats: number, trialEndsAt: Date | null) => {
    const { name, analyses, refactorings } = includedPlans[id];
    const limits = { analysis: analyses, refactoring: refactorings };
    return { plan: { id, name }, limits, seats, period, trialEndsAt };
  };

  if (subscription && (!subscription.endsAt || subscription.endsAt > now)) {
    const { plan: id, planVersion, seats } = subscription;
    const plan = paidPlans.find((entry) => entry.id === id && entry.version === planVersion);
    if (!plan) throw new Error(`There is no version ${planVersion} of the plan ${id}.`);
    return {
      plan: { id, name: plan.name },
      limits: { analysis: plan.analyses * seats, refactoring: plan.refactorings * seats },
      seats,
      period,
      trialEndsAt: null,
    };
  }
  if (workspace.kind === 'guest') return include('guest', 1, null);
  if (workspace.kind === 'personal') return include('free', 1, null);
  const trialEndsAt = new Date(workspace.createdAt.getTime() + TRIAL_DAYS * 86_400_000);
  return include(trialEndsAt > now ? 'trial' : 'ended', TRIAL_SEATS, trialEndsAt);
}

const amountSchema = z.object({ used: z.number().int(), limit: z.number().int() });

/** What the active workspace has used, and what its plan allows. */
export const usageSchema = z.object({
  plan: z.object({
    id: z.enum(['guest', 'free', 'trial', 'ended', ...paidPlanIdSchema.options]),
    name: z.string(),
  }),
  trial_ends_at: z.iso.datetime().nullable(),
  period: z.object({ start: z.iso.datetime(), end: z.iso.datetime() }),
  analyses: amountSchema,
  refactorings: amountSchema,
  /** Members and pending invitations. */
  seats: amountSchema,
});
export type Usage = z.infer<typeof usageSchema>;
