import { describe, expect, it } from 'vitest';
import {
  currentPlan,
  paidPlans,
  resolveEntitlements,
  type Subscription,
  TRIAL_DAYS,
} from './plans';

const now = new Date('2026-12-31T23:30:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
const team: Subscription = { plan: 'team', planVersion: 1, seats: 4, endsAt: null };

it('gives each plan version one meaning', () => {
  const keys = paidPlans.map(({ id, version }) => `${id} ${version}`);
  expect(new Set(keys).size).toBe(keys.length);
  expect(currentPlan('team').name).toBe('Team');
});

describe('without a subscription', () => {
  it('counts a visitor by the day', () => {
    const result = resolveEntitlements({ kind: 'guest', createdAt: now }, null, now);
    expect(result).toMatchObject({ plan: { id: 'guest' }, limits: { analysis: 3 }, seats: 1 });
    expect(result.period).toEqual({
      start: new Date('2026-12-31T00:00:00Z'),
      end: new Date('2027-01-01T00:00:00Z'),
    });
  });

  it('counts a personal workspace by the month, across a new year', () => {
    const result = resolveEntitlements({ kind: 'personal', createdAt: daysAgo(400) }, null, now);
    expect(result).toMatchObject({ plan: { id: 'free' }, limits: { analysis: 20 } });
    expect(result.period).toEqual({
      start: new Date('2026-12-01T00:00:00Z'),
      end: new Date('2027-01-01T00:00:00Z'),
    });
  });

  it.each([
    [TRIAL_DAYS - 0.01, 'trial', 50],
    [TRIAL_DAYS, 'ended', 0],
  ])('gives an organization that is %d days old the plan "%s"', (age, plan, analysis) => {
    const organization = { kind: 'organization', createdAt: daysAgo(age) } as const;
    expect(resolveEntitlements(organization, null, now)).toMatchObject({
      plan: { id: plan },
      limits: { analysis },
    });
  });
});

describe('with a subscription', () => {
  const organization = { kind: 'organization', createdAt: daysAgo(100) } as const;

  it('shares the allowance of every seat', () => {
    expect(resolveEntitlements(organization, team, now)).toMatchObject({
      plan: { id: 'team', name: 'Team' },
      limits: { analysis: 2_000, refactoring: 400 },
      seats: 4,
      trialEndsAt: null,
    });
  });

  it('falls back once it has ended, and not before', () => {
    const until = (endsAt: Date) => resolveEntitlements(organization, { ...team, endsAt }, now);
    expect(until(new Date(now.getTime() + 1)).plan.id).toBe('team');
    expect(until(now).plan.id).toBe('ended');
  });

  it('refuses a version that does not exist rather than guess', () => {
    const unknown = { ...team, planVersion: 99 };
    expect(() => resolveEntitlements(organization, unknown, now)).toThrow(/version 99/);
  });
});
