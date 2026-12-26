import { FILE_HEADERS_ONLY, formatPatch, structuredPatch } from 'diff';

/**
 * A unified diff that `patch` and `git apply` accept. We never learn what the
 * file is called, so the name is a placeholder: `patch your_file.py changes.patch`.
 */
export const createPatch = (original: string, output: string): string =>
  formatPatch(
    structuredPatch('a/source.py', 'b/source.py', original, output, '', '', { context: 3 }),
    FILE_HEADERS_ONLY,
  );
