import {
  currentPlan,
  includedPlans,
  type PaidPlan,
  TRIAL_DAYS,
  TRIAL_SEATS,
} from '@tracefold/contracts';
import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClass } from '@/components/button';
import { Notice } from '@/components/notice';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'What each Tracefold plan includes, for one person and for teams.',
  alternates: { canonical: '/pricing' },
};

const { guest, free, trial } = includedPlans;
const pro = currentPlan('pro');
const teamPlans = [currentPlan('team'), currentPlan('business')];

const price = ({ monthlyPrice: { currency, minorUnits } }: PaidPlan) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(
    minorUnits / 100,
  );
const amount = (count: number) => count.toLocaleString('en');

function Allowance({ of }: { of: { analyses: number; refactorings: number } }) {
  return (
    <ul className="mt-5 grid gap-1">
      <li>{amount(of.analyses)} analyses a month</li>
      <li>{amount(of.refactorings)} refactorings a month</li>
    </ul>
  );
}

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
      <h1 className="text-2xl">Pricing</h1>
      <p className="mt-3 max-w-[65ch] text-muted">
        Plans differ only in how much you can run. Every report has the same measurements and
        checks.
      </p>
      <div className="mt-6 max-w-[65ch]">
        <Notice title="Paid plans are not on sale yet">
          The prices below are proposed and may change. Free accounts and team trials work now.
        </Notice>
      </div>

      <section aria-labelledby="one-person" className="mt-12">
        <h2 id="one-person" className="text-xl">
          For one person
        </h2>
        <div className="mt-6 panel grid shadow-float md:grid-cols-[3fr_2fr]">
          <div className="bg-surface p-6 sm:p-8">
            <h3 className="text-lg">{free.name}</h3>
            <p className="mt-3 text-3xl font-bold tracking-tight">₹0</p>
            <Allowance of={free} />
            <Link href="/sign-up" className={`mt-6 ${buttonClass()}`}>
              Create an account
            </Link>
          </div>
          <div className="border-t border-line bg-sunken p-6 sm:p-8 md:border-t-0 md:border-l">
            <h3 className="text-lg">{pro.name}</h3>
            <p className="mt-3 text-3xl font-bold tracking-tight">
              {price(pro)}{' '}
              <span className="text-sm font-normal tracking-normal text-muted">a month</span>
            </p>
            <Allowance of={pro} />
          </div>
        </div>
        <p className="mt-4 text-sm text-muted">
          Without an account you can run {guest.analyses} analyses and {guest.refactorings}{' '}
          refactoring a day.
        </p>
      </section>

      <section aria-labelledby="teams" className="mt-14">
        <h2 id="teams" className="text-xl">
          For teams
        </h2>
        <p className="mt-3 max-w-[65ch] text-muted">
          An organization shares one allowance. Each seat adds to it, and anyone can use what is
          left.
        </p>
        <div
          className="panel mt-6 overflow-x-auto px-6 py-2"
          tabIndex={0}
          role="region"
          aria-label="Team plans"
        >
          <table className="w-full min-w-xl text-left text-sm">
            <thead>
              <tr className="border-b border-line-strong text-muted">
                {['Plan', 'Each seat, a month', 'Analyses', 'Refactorings', 'Seats'].map(
                  (label) => (
                    <th key={label} scope="col" className="py-3 pr-4 font-medium">
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {teamPlans.map((plan) => (
                <tr key={plan.id}>
                  <th scope="row" className="py-4 pr-4 text-base font-semibold">
                    {plan.name}
                  </th>
                  <td className="py-4 pr-4 text-base font-semibold">{price(plan)}</td>
                  <td className="py-4 pr-4">{amount(plan.analyses)} per seat</td>
                  <td className="py-4 pr-4">{amount(plan.refactorings)} per seat</td>
                  <td className="py-4 pr-4">{plan.minSeats} or more</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel mt-6 bg-accent-wash p-6 sm:p-8">
          <h3 className="text-lg">Every organization starts with a trial</h3>
          <p className="mt-2 max-w-[65ch] text-muted">
            It lasts {TRIAL_DAYS} days, for up to {TRIAL_SEATS} people, with {trial.analyses}{' '}
            analyses and {trial.refactorings} refactorings a month. Afterwards reports stay
            readable, but new work needs a plan.
          </p>
          <p className="mt-4">
            <Link href="/workspace/new" className="link">
              Create an organization
            </Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="counting" className="mt-14 max-w-[65ch]">
        <h2 id="counting" className="text-xl">
          How work is counted
        </h2>
        <p className="mt-3 text-muted">
          One submission is one analysis, and one proposal is one refactoring. Work that fails or
          that you cancel is given back. Months and days begin at midnight UTC.
        </p>
      </section>
    </div>
  );
}
