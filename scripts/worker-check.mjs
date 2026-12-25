// Lint, format, type and test checks for the Python service, run in parallel.
import { spawn } from 'node:child_process';
import { analysisService, requireUv } from './uv.mjs';

requireUv();
const checks = [
  ['ruff', 'check', '.'],
  ['ruff', 'format', '--check', '.'],
  ['mypy'],
  ['pytest', '-q', 'tests/test_refactoring.py'],
  ['pytest', '-q', '--ignore=tests/test_refactoring.py'],
];

const run = (command) =>
  new Promise((resolve) => {
    const child = spawn('uv', ['run', ...command], { cwd: analysisService });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (chunk) => (output += chunk));
    }
    child.on('close', (code) => {
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${command.join(' ')}`);
      if (code !== 0) console.log(output);
      resolve(code);
    });
  });

const codes = await Promise.all(checks.map(run));
process.exit(codes.some(Boolean) ? 1 : 0);
