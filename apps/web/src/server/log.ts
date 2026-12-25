import 'server-only';

type Fields = Record<string, string | number | null | undefined>;

/** One JSON object per line. Callers must never pass source code. */
export function log(level: 'info' | 'error', event: string, fields: Fields): void {
  const entry = { time: new Date().toISOString(), level, event, ...fields };
  process.stdout.write(`${JSON.stringify(entry)}\n`);
}

/**
 * Where an error happened, without its message: a database error's message
 * includes query parameters, and a parser's can quote its input.
 */
export function describeError(error: unknown): Fields {
  if (!(error instanceof Error)) return { error_type: typeof error };
  const root = error.cause instanceof Error ? error.cause : error;
  const frames = (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
  return {
    error_type: root.name,
    error_code: 'code' in root ? String(root.code) : undefined,
    stack: frames.slice(0, 8).join('\n'),
  };
}
