import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDatabase } from './client';

export async function applyMigrations(ownerUrl: string): Promise<void> {
  const database = createDatabase(ownerUrl, 1);
  try {
    await migrate(database, {
      migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)),
    });
  } finally {
    await database.$client.end();
  }
}
