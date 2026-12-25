import { applyMigrations } from './migrate';

/** Matches the roles created by infrastructure/docker/postgres-init. */
const url = (role: string) => `postgres://${role}:${role}@127.0.0.1:5442/tracefold_test`;

export const testDatabaseUrls = {
  owner: process.env.TEST_DATABASE_OWNER_URL ?? url('tracefold_owner'),
  app: process.env.TEST_DATABASE_URL ?? url('tracefold_app'),
  worker: process.env.TEST_DATABASE_WORKER_URL ?? url('tracefold_worker'),
};

export const migrateTestDatabase = () => applyMigrations(testDatabaseUrls.owner);
