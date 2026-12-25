const DEFAULT = '/analyses';

/**
 * Where to go after signing in. Anything but a path on this site is ignored,
 * so a crafted link cannot send people elsewhere.
 */
export function safeNextPath(next: string | null): string {
  if (!next?.startsWith('/')) return DEFAULT;
  const origin = 'http://site.invalid';
  if (!URL.canParse(next, origin)) return DEFAULT;
  const url = new URL(next, origin);
  return url.origin === origin ? url.pathname + url.search : DEFAULT;
}

/** Loads the page again, so nothing from the previous account stays in memory. */
export const leaveTo = (path: string): void => window.location.assign(path);
