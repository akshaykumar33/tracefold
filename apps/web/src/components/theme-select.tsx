'use client';

import { chooseTheme, type ThemeChoice } from '@/lib/browser-state';

export function ThemeSelect({ initial }: { initial: ThemeChoice }) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      Theme
      <select
        defaultValue={initial}
        onChange={(event) => chooseTheme(event.target.value as ThemeChoice)}
        className="min-h-11 rounded-md border border-line-strong bg-surface px-2 text-ink"
      >
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
