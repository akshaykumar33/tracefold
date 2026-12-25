import 'server-only';
import { createDatabase, type Database } from '@tracefold/database';
import { env } from './env';

// Development reloads modules on every edit; the global keeps one pool.
const store = globalThis as typeof globalThis & { tracefoldDatabase?: Database };

export const database = (): Database =>
  (store.tracefoldDatabase ??= createDatabase(env().DATABASE_URL));
