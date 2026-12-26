import { testDatabaseUrls } from '@tracefold/database/testing-urls';
import { defineConfig } from '@playwright/test';
import { ADDRESS_HEADER, OUTBOX } from './e2e/people';

const port = 3101;
const providerPort = 3102;
const baseURL = `http://localhost:${port}`;

const env = {
  APP_ENV: 'test',
  APP_URL: baseURL,
  DATABASE_OWNER_URL: testDatabaseUrls.owner,
  DATABASE_URL: testDatabaseUrls.app,
  DATABASE_WORKER_URL: testDatabaseUrls.worker,
  // Fixed keys: this database never holds anything but test data.
  SOURCE_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
  SOURCE_ENCRYPTION_KEY_ID: 'test',
  SESSION_SECRET: Buffer.alloc(32, 1).toString('base64'),
  SOURCE_TTL_MINUTES: '60',
  SUBMISSIONS_PER_HOUR: '10000',
  CLIENT_IP_HEADER: ADDRESS_HEADER,
  EMAIL_OUTBOX: OUTBOX,
  AI_ASSIST_ENABLED: 'true',
};
const providerUrl = `http://127.0.0.1:${providerPort}`;

/** Runs the built app and the real worker against the test database. */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'node e2e/fake-anthropic.mjs',
      url: providerUrl,
      env: { PORT: String(providerPort) },
    },
    {
      command: `pnpm --filter @tracefold/database migrate && pnpm exec next start --port ${port}`,
      url: `${baseURL}/api/health/ready`,
      env,
    },
    {
      command: 'uv run python -m tracefold_analysis.worker',
      cwd: '../../services/analysis',
      wait: { stdout: /worker_connected/ },
      env: { ...env, ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: providerUrl },
    },
  ],
});
