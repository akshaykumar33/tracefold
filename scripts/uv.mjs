import { spawnSync } from 'node:child_process';

/** The command line for a tool inside the Python service's environment. */
export const analysisService = new URL('../services/analysis/', import.meta.url);

export function requireUv() {
  if (spawnSync('uv', ['--version'], { stdio: 'ignore' }).status !== 0) {
    console.error(
      'uv is not on PATH. Install it from https://docs.astral.sh/uv/ and reopen the terminal.',
    );
    process.exit(1);
  }
}
