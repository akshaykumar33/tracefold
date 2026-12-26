'use client';

import { useId, useRef } from 'react';
import { chooseTheme, type ThemeChoice, useThemeChoice } from '@/lib/browser-state';
import { CircleHalfIcon, MoonIcon, SunIcon } from './icons';

const themes = [
  { value: 'light', label: 'Light', icon: SunIcon },
  { value: 'dark', label: 'Dark', icon: MoonIcon },
  { value: 'system', label: 'System', icon: CircleHalfIcon },
] as const;

/** Written out, because both have to show whichever theme the page is in. */
const swatches = {
  light: {
    bar: 'var(--color-cobalt)',
    page: '#f2f4f8',
    sheet: '#fcfdfe',
    ink: '#0e172d',
    line: '#8d93a5',
  },
  dark: { bar: '#2e3238', page: '#0d0e12', sheet: '#191c21', ink: '#eff0f3', line: '#82858e' },
};

/** A sheet in miniature, in the colours the choice would give. */
function Preview({ theme }: { theme: keyof typeof swatches }) {
  const { bar, page, sheet, ink, line } = swatches[theme];
  return (
    <span className="block h-full" style={{ background: page }}>
      <span className="block h-2.5" style={{ background: bar }} />
      <span className="mx-2 mt-2 block h-1.5 w-7" style={{ background: ink }} />
      <span className="mx-2 mt-1.5 grid gap-1 p-1.5" style={{ background: sheet }}>
        <span className="block h-1 w-9" style={{ background: line }} />
        <span className="block h-1 w-6 bg-canary" />
      </span>
    </span>
  );
}

/** Opens from the header, with a picture of each theme. */
export function ThemeMenu({ initial }: { initial: ThemeChoice }) {
  const choice = useThemeChoice(initial);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  return (
    <div className="relative max-sm:hidden">
      <button
        ref={trigger}
        type="button"
        popoverTarget={id}
        className="grid size-11 place-items-center rounded-md text-muted transition-colors hover:bg-sunken hover:text-ink"
      >
        <SunIcon weight="bold" aria-hidden className="size-4.5 dark:hidden" />
        <MoonIcon weight="bold" aria-hidden className="hidden size-4.5 dark:block" />
        <span className="sr-only">Appearance</span>
      </button>
      <div
        id={id}
        popover="auto"
        className="menu pop inset-auto top-15 right-4 m-0 p-4 sm:right-[max(1.5rem,calc((100vw-80rem)/2+1.5rem))]"
      >
        <fieldset className="grid grid-cols-3 gap-3">
          <legend className="mb-3 text-sm font-semibold">Appearance</legend>
          {themes.map(({ value, label }) => (
            <label key={value} className="group text-center text-xs font-medium">
              <input
                type="radio"
                name="appearance"
                value={value}
                checked={choice === value}
                onChange={() => chooseTheme(value, trigger.current ?? undefined)}
                className="peer sr-only"
              />
              <span
                aria-hidden
                className="relative block h-17 w-25 overflow-clip rounded-md border border-line-strong outline-offset-2 transition-[outline-color] peer-checked:outline-3 peer-checked:outline-accent peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-accent"
              >
                <Preview theme={value === 'dark' ? 'dark' : 'light'} />
                {value === 'system' && (
                  <span className="absolute inset-0 [clip-path:polygon(62%_0,100%_0,100%_100%,38%_100%)]">
                    <Preview theme="dark" />
                  </span>
                )}
              </span>
              <span className="mt-2.5 block text-muted peer-checked:text-ink">{label}</span>
            </label>
          ))}
        </fieldset>
      </div>
    </div>
  );
}

/** The same choice as one row, for the footer and small screens. */
export function ThemeSwitch({ initial }: { initial: ThemeChoice }) {
  const choice = useThemeChoice(initial);
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Theme</legend>
      <div className="flex rounded-[10px] bg-sunken p-1">
        {themes.map(({ value, label, icon: Icon }) => (
          <label
            key={value}
            className="flex min-h-10 items-center gap-2 rounded-[7px] px-3 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink has-checked:bg-fill has-checked:text-on-fill has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name="theme"
              value={value}
              checked={choice === value}
              onChange={(event) =>
                chooseTheme(value, event.currentTarget.parentElement ?? undefined)
              }
              className="sr-only"
            />
            <Icon weight="bold" aria-hidden className="size-4" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
