// Creates .env from the template with freshly generated secrets.
// Refuses to touch an existing file: overwriting it would orphan encrypted rows.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const target = new URL('../.env', import.meta.url);
if (existsSync(target)) {
  console.log('.env already exists; left unchanged.');
  process.exit(0);
}

const template = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
const contents = template.replace(
  /^(SOURCE_ENCRYPTION_KEY|SESSION_SECRET)=$/gm,
  (_, name) => `${name}=${randomBytes(32).toString('base64')}`,
);
writeFileSync(target, contents, { mode: 0o600 });
console.log('Created .env with new local secrets.');
