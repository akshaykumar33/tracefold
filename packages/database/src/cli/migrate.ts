import { applyMigrations } from '../migrate';

const url = process.env.DATABASE_OWNER_URL;
if (!url) throw new Error('DATABASE_OWNER_URL is not set. Run `pnpm run setup` first.');
await applyMigrations(url);
console.log('Database is up to date.');
