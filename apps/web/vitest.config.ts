import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { testDatabaseUrls } from '@tracefold/database/testing-urls';
import { defineConfig } from 'vitest/config';

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const outbox = path.join(tmpdir(), 'tracefold-test-outbox');

export default defineConfig({
  resolve: {
    alias: {
      '@': local('./src'),
      // Throws outside a React Server build; tests are server-side anyway.
      'server-only': local('./test/empty.ts'),
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    globalSetup: './test/setup.ts',
    env: {
      APP_ENV: 'test',
      APP_URL: 'http://localhost:3100',
      DATABASE_URL: testDatabaseUrls.app,
      SOURCE_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
      SOURCE_ENCRYPTION_KEY_ID: 'test',
      SESSION_SECRET: Buffer.alloc(32, 1).toString('base64'),
      SUBMISSIONS_PER_HOUR: '5',
      CLIENT_IP_HEADER: 'x-client-ip',
      EMAIL_OUTBOX: outbox,
    },
  },
});
