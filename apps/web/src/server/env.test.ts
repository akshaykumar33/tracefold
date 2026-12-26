import { expect, it } from 'vitest';
import { parseEnv } from './env';

const key = Buffer.alloc(32).toString('base64');
const valid = {
  APP_ENV: 'local',
  APP_URL: 'http://localhost:3100',
  DATABASE_URL: 'postgres://x',
  SOURCE_ENCRYPTION_KEY: key,
  SOURCE_ENCRYPTION_KEY_ID: 'k',
  SESSION_SECRET: key,
};

it('applies defaults', () => {
  expect(parseEnv(valid)).toMatchObject({ SOURCE_TTL_MINUTES: 60, SUBMISSIONS_PER_HOUR: 60 });
});

it('keeps AI assistance off unless it is turned on', () => {
  expect(parseEnv(valid).AI_ASSIST_ENABLED).toBe(false);
  expect(parseEnv({ ...valid, AI_ASSIST_ENABLED: 'false' }).AI_ASSIST_ENABLED).toBe(false);
  expect(parseEnv({ ...valid, AI_ASSIST_ENABLED: 'true' }).AI_ASSIST_ENABLED).toBe(true);
});

it('names every bad variable without printing its value', () => {
  const broken = { ...valid, SESSION_SECRET: 'hunter2', DATABASE_URL: '' };
  expect(() => parseEnv(broken)).toThrow(/DATABASE_URL.*SESSION_SECRET/);
  expect(() => parseEnv(broken)).not.toThrow(/hunter2/);
});

it('requires https and a trusted address header in production', () => {
  const production = { ...valid, APP_ENV: 'production' };
  expect(() => parseEnv(production)).toThrow(/CLIENT_IP_HEADER.*SMTP_URL.*APP_URL/);
  const url = 'https://tracefold.example';
  expect(() =>
    parseEnv({
      ...production,
      SMTP_URL: 'smtps://mail.example',
      APP_URL: url,
      CLIENT_IP_HEADER: 'x-ip',
    }),
  ).not.toThrow();
});
