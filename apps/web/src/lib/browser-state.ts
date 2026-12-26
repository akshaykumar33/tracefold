'use client';

import { useSyncExternalStore } from 'react';

const THEME_EVENT = 'tracefold:theme';

export type ThemeChoice = 'system' | 'light' | 'dark';

const watchQuery = (query: string) => (notify: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};

const DARK = '(prefers-color-scheme: dark)';
/** Monaco does not support touch input or very narrow layouts. */
const COMPACT = '(max-width: 640px), (pointer: coarse)';
const watchDark = watchQuery(DARK);
const watchCompact = watchQuery(COMPACT);

export const useIsCompact = (): boolean =>
  useSyncExternalStore(
    watchCompact,
    () => window.matchMedia(COMPACT).matches,
    () => false,
  );

function watchTheme(notify: () => void) {
  const stopWatching = watchDark(notify);
  window.addEventListener(THEME_EVENT, notify);
  return () => {
    stopWatching();
    window.removeEventListener(THEME_EVENT, notify);
  };
}

export const useIsDark = (): boolean =>
  useSyncExternalStore(
    watchTheme,
    () => {
      const choice = document.documentElement.dataset.theme;
      return choice ? choice === 'dark' : window.matchMedia(DARK).matches;
    },
    () => false,
  );

/** The server knows the choice from the cookie, and passes it for the first render. */
export const useThemeChoice = (initial: ThemeChoice): ThemeChoice =>
  useSyncExternalStore(
    watchTheme,
    () => (document.documentElement.dataset.theme as ThemeChoice | undefined) ?? 'system',
    () => initial,
  );

const never = () => () => {};

/** False until the page's script is running, when a form would be sent by the browser itself. */
export const useIsHydrated = (): boolean =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

export const useIsMac = (): boolean =>
  useSyncExternalStore(
    never,
    () => /mac|iphone|ipad/i.test(navigator.platform),
    () => false,
  );

/** Kept in a cookie so the server can render the right theme immediately. */
export function chooseTheme(choice: ThemeChoice): void {
  if (choice === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
  document.cookie = `theme=${choice}; path=/; max-age=31536000; samesite=lax`;
  window.dispatchEvent(new Event(THEME_EVENT));
}

function watchConnection(notify: () => void) {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
}

export const useIsOffline = (): boolean =>
  useSyncExternalStore(
    watchConnection,
    () => !navigator.onLine,
    () => false,
  );
