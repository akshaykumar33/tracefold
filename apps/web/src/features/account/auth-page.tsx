import { FileClock, KeyRound, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Mark } from '@/components/mark';

const reasons = [
  { icon: FileClock, text: 'Reports stay until you remove them, not for 24 hours.' },
  { icon: Users, text: 'Share them with a team, with a role for each person.' },
  { icon: KeyRound, text: 'Use the same analysis from your own scripts, with API keys.' },
];

export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-20">
      <div className="panel grid shadow-float lg:grid-cols-2">
        <div className="p-6 sm:p-10">
          <h1 className="text-xl">{title}</h1>
          <div className="mt-6 grid gap-6">{children}</div>
        </div>
        <div className="hidden flex-col justify-between gap-12 border-l border-line bg-accent-wash p-10 lg:flex">
          <Mark className="size-20" />
          <div>
            <h2 className="text-lg">What an account adds</h2>
            <ul className="mt-5 grid gap-4 text-sm">
              {reasons.map(({ icon: Icon, text }) => (
                <li key={text} className="flex gap-3">
                  <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-accent" />
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
