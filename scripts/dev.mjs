// Runs the web server and the analysis worker together. Ctrl+C stops both.
import { spawn } from 'node:child_process';
import { analysisService, requireUv } from './uv.mjs';

requireUv();
const web = new URL('../apps/web/', import.meta.url);
const windows = process.platform === 'win32';
const children = [
  spawn('pnpm', ['dev'], { cwd: web, stdio: 'inherit', shell: windows }),
  spawn('uv', ['run', '--env-file', '../../.env', 'python', '-m', 'tracefold_analysis.worker'], {
    cwd: analysisService,
    stdio: 'inherit',
  }),
];

let isStopping = false;
function stop(code) {
  if (isStopping) return;
  isStopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const child of children) child.on('exit', (code) => stop(code ?? 0));
for (const name of ['SIGINT', 'SIGTERM']) process.on(name, () => stop(0));
