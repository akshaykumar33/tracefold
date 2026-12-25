import pg from 'pg';

export const { DatabaseError } = pg;
export type DatabaseError = pg.DatabaseError;
export { createDatabase, withWorkspace, type Database, type Transaction } from './client';
export * from './schema';
