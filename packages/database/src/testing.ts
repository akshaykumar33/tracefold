import { applyMigrations } from './migrate';
import { testDatabaseUrls } from './testing-urls';

export { testDatabaseUrls };

export const migrateTestDatabase = () => applyMigrations(testDatabaseUrls.owner);
