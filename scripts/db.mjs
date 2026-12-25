// Runs a project-private PostgreSQL cluster from locally installed binaries,
// for machines where Docker is unavailable. It lives in .data/, listens on
// loopback port 5442 and never touches any other PostgreSQL server.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dataDir = path.join(root, '.data', 'postgres');
const logFile = path.join(root, '.data', 'postgres.log');
const port = '5442';
const owner = 'tracefold_owner';

function binary(name) {
  const file = process.platform === 'win32' ? `${name}.exe` : name;
  const folders = [process.env.PG_BIN, ...(process.env.PATH ?? '').split(path.delimiter)];
  const folder = folders.find((candidate) => candidate && existsSync(path.join(candidate, file)));
  if (!folder) throw new Error(`${name} not found. Add PostgreSQL 17+ to PATH or set PG_BIN.`);
  return path.join(folder, file);
}

const run = (name, args, options = {}) =>
  execFileSync(binary(name), args, { stdio: ['ignore', 'ignore', 'inherit'], ...options });

const isRunning = () =>
  spawnSync(binary('pg_ctl'), ['status', '-D', dataDir], { stdio: 'ignore' }).status === 0;

function initialise() {
  mkdirSync(path.dirname(dataDir), { recursive: true });
  const passwordFile = path.join(root, '.data', 'initdb-password');
  writeFileSync(passwordFile, owner, { mode: 0o600 });
  try {
    run('initdb', [
      ...['-D', dataDir, '-U', owner, '--pwfile', passwordFile],
      ...['-A', 'scram-sha-256', '-E', 'UTF8', '--locale=C'],
    ]);
  } finally {
    rmSync(passwordFile);
  }
}

function start() {
  const isNew = !existsSync(path.join(dataDir, 'PG_VERSION'));
  if (isNew) initialise();
  if (!isRunning()) {
    const settings = `-p ${port} -c listen_addresses=127.0.0.1 -c shared_buffers=64MB`;
    run('pg_ctl', ['start', '-w', '-D', dataDir, '-l', logFile, '-o', settings], {
      stdio: 'ignore',
    });
  }
  if (isNew) {
    const env = { ...process.env, PGPASSWORD: owner };
    const connection = ['-h', '127.0.0.1', '-p', port, '-U', owner, '-v', 'ON_ERROR_STOP=1'];
    const roles = path.join(root, 'infrastructure/docker/postgres-init/01-roles.sql');
    run('psql', [...connection, '-d', 'postgres', '-c', 'CREATE DATABASE tracefold'], { env });
    run('psql', [...connection, '-d', 'tracefold', '-f', roles], { env });
  }
  console.log(`PostgreSQL is running on 127.0.0.1:${port}.`);
}

const command = process.argv[2];
if (command === 'start') start();
else if (command === 'stop') run('pg_ctl', ['stop', '-D', dataDir, '-m', 'fast']);
else if (command === 'status') console.log(isRunning() ? 'running' : 'stopped');
else {
  console.error('Usage: node scripts/db.mjs <start|stop|status>');
  process.exit(1);
}
