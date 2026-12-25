import 'server-only';
import { identities, sessions, twoFactors, users, verifications } from '@tracefold/database';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { twoFactor } from 'better-auth/plugins';
import { z } from 'zod';
import { keyedHash } from './crypto';
import { database } from './database';
import { env } from './env';
import { ApiError } from './errors';
import { describeError, log } from './log';
import { existingAccountEmail, passwordResetEmail, sendMail, verificationEmail } from './mail';
import { consume, limitEmailsTo, limitSignInsTo } from './rate-limit';
import { isSecure } from './session';
import { soleOwnerships } from './workspaces';

/** Set by our own route after reading the trusted proxy's header. */
export const ADDRESS_HEADER = 'x-tracefold-address';
export const MIN_PASSWORD_LENGTH = 12;

const HOUR = 3_600;
const DAY = 24 * HOUR;

const emailLimits: Record<string, (email: string) => Promise<void>> = {
  '/sign-in/email': limitSignInsTo,
  '/sign-up/email': limitEmailsTo,
  '/request-password-reset': limitEmailsTo,
  '/send-verification-email': limitEmailsTo,
};

const limitByEmail = createAuthMiddleware(async ({ path, body }) => {
  const limit = emailLimits[path];
  const claims = z.object({ email: z.string() }).safeParse(body);
  if (!limit || !claims.success) return;
  try {
    await limit(claims.data.email);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    throw new APIError('TOO_MANY_REQUESTS', { message: error.message });
  }
});

/** Says so before the database refuses, with the names of the workspaces. */
async function checkNotOnlyOwner({ id }: { id: string }): Promise<void> {
  const names = await soleOwnerships(id);
  if (names.length === 0) return;
  throw new APIError('CONFLICT', {
    message: `Delete these workspaces or make someone else an owner first: ${names.join(', ')}.`,
  });
}

const createAuth = () =>
  betterAuth({
    appName: 'Tracefold',
    baseURL: env().APP_URL,
    basePath: '/api/auth',
    // A key of its own, so no value signed for one purpose is valid in another.
    secret: keyedHash('auth', '').toString('base64'),
    database: drizzleAdapter(database(), {
      provider: 'pg',
      transaction: true,
      schema: {
        user: users,
        session: sessions,
        account: identities,
        verification: verifications,
        twoFactor: twoFactors,
      },
    }),
    advanced: {
      cookiePrefix: 'tracefold',
      useSecureCookies: isSecure(),
      database: { generateId: 'uuid' },
      ipAddress: { ipAddressHeaders: [ADDRESS_HEADER] },
    },
    // Addresses are used for rate limits but not kept with the session.
    databaseHooks: {
      session: {
        create: {
          before: (session) => Promise.resolve({ data: { ...session, ipAddress: null } }),
        },
      },
    },
    session: { expiresIn: 7 * DAY, updateAge: DAY },
    user: { deleteUser: { enabled: true, beforeDelete: checkNotOnlyOwner } },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      resetPasswordTokenExpiresIn: HOUR,
      revokeSessionsOnPasswordReset: true,
      // The fragment never reaches a server, so the token stays out of logs.
      sendResetPassword: ({ user, token }) => {
        sendMail(passwordResetEmail(user.email, `${env().APP_URL}/reset-password#${token}`));
        return Promise.resolve();
      },
      onExistingUserSignUp: ({ user }) => {
        sendMail(existingAccountEmail(user.email));
        return Promise.resolve();
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: HOUR,
      sendVerificationEmail: ({ user, url }) => {
        sendMail(verificationEmail(user.email, url));
        return Promise.resolve();
      },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 120,
      customStorage: {
        consume: async (key, { window, max }) => {
          const subject = keyedHash('limit', `auth\0${window}\0${key}`);
          const retryAfter = await consume(subject, { max, windowMs: window * 1000 });
          return { allowed: retryAfter === null, retryAfter };
        },
      },
    },
    hooks: { before: limitByEmail },
    plugins: [twoFactor({ issuer: 'Tracefold' })],
    telemetry: { enabled: false },
    logger: {
      // Its messages can quote an address, so only the level is kept.
      log: (level) => {
        if (level === 'error') log('error', 'auth_error', {});
      },
    },
    onAPIError: { onError: (error) => log('error', 'auth_api_error', describeError(error)) },
  });

let cached: ReturnType<typeof createAuth> | undefined;

/** Created on first use, so that building the app does not need secrets. */
export const auth = () => (cached ??= createAuth());
