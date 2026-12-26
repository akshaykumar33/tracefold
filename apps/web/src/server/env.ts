import 'server-only';
import { z } from 'zod';

const key = z
  .string()
  .transform((value) => Buffer.from(value, 'base64'))
  .refine((bytes) => bytes.length === 32, 'must be 32 bytes, base64 encoded');

const schema = z
  .object({
    APP_ENV: z.enum(['local', 'test', 'development', 'preview', 'staging', 'production']),
    APP_URL: z.url(),
    DATABASE_URL: z.string().min(1),
    SOURCE_ENCRYPTION_KEY: key,
    SOURCE_ENCRYPTION_KEY_ID: z.string().min(1),
    SESSION_SECRET: key,
    SOURCE_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),
    SUBMISSIONS_PER_HOUR: z.coerce.number().int().min(1).default(60),
    /**
     * Offers the refactoring mode that sends source to this company, and names
     * it to the person choosing. The worker needs the same setting, and the API
     * key, which this server never sees.
     */
    AI_ASSIST_PROVIDER: z.enum(['openai', 'anthropic']).optional(),
    /**
     * Header in which the trusted proxy reports the client address. Without it
     * all visitors share one rate limit, because any address a client sends
     * itself could be forged.
     */
    CLIENT_IP_HEADER: z.string().min(1).optional(),
    /** smtp:// or smtps:// address of the mail server, with its credentials. */
    SMTP_URL: z
      .string()
      .regex(/^smtps?:\/\//, 'must start with smtp:// or smtps://')
      .optional(),
    EMAIL_FROM: z.string().min(3).default('Tracefold <no-reply@localhost>'),
    /** Without a mail server, messages are written here instead of sent. */
    EMAIL_OUTBOX: z.string().min(1).default('../../.data/outbox'),
  })
  .refine((env) => env.APP_ENV !== 'production' || env.CLIENT_IP_HEADER, {
    path: ['CLIENT_IP_HEADER'],
    message: 'is required in production',
  })
  .refine((env) => ['local', 'test'].includes(env.APP_ENV) || env.SMTP_URL, {
    path: ['SMTP_URL'],
    message: 'is required outside local and test',
  })
  .refine((env) => env.APP_ENV !== 'production' || env.APP_URL.startsWith('https://'), {
    path: ['APP_URL'],
    message: 'must use https in production',
  });

export type Env = z.output<typeof schema>;

/** Throws an error that names each bad variable but never prints its value. */
export function parseEnv(variables: Record<string, string | undefined>): Env {
  const result = schema.safeParse(variables);
  if (result.success) return result.data;
  const problems = result.error.issues.map(({ path, message }) => `${path.join('.')} ${message}`);
  throw new Error(`Invalid environment: ${problems.join('; ')}`);
}

let cached: Env | undefined;

/** Read lazily, so that building the app does not need runtime secrets. */
export const env = (): Env => (cached ??= parseEnv(process.env));
