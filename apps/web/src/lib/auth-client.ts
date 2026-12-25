import { RequestError } from './api-client';

/** A refusal from the sign-in service. `code` is stable, `message` is for people. */
export class AuthError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/** Better wording than the service's own, for the cases people meet. */
const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'That email and password do not match. Try again or reset it.',
  EMAIL_NOT_VERIFIED: 'Confirm your email address first, with the link we sent you.',
  INVALID_PASSWORD: 'That is not your current password.',
  PASSWORD_TOO_SHORT: 'Use at least 12 characters.',
  PASSWORD_TOO_LONG: 'Use at most 128 characters.',
  INVALID_EMAIL: 'Enter an email address, such as name@example.com.',
  INVALID_TOKEN: 'This link was already used or has expired. Ask for a new one.',
  INVALID_CODE: 'That code is not right. Use the newest one from your app.',
  INVALID_BACKUP_CODE: 'That backup code is not right, or was already used.',
  SESSION_EXPIRED: 'Sign out and in again first, to confirm it is you.',
};

async function request<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/auth${path}`, init);
  } catch {
    throw new RequestError('network', 'Could not reach Tracefold. Check your connection.');
  }
  const body = (await response.json().catch(() => null)) as unknown;
  if (response.ok) return body as T;
  const { code = '', message = '' } = (body ?? {}) as { code?: string; message?: string };
  if (response.status === 429 && !message.startsWith('Hourly')) {
    throw new AuthError('RATE_LIMITED', 'Too many attempts. Wait a minute, then try again.');
  }
  const fallback =
    response.status < 500 && message ? message : 'Something went wrong on our side. Try again.';
  throw new AuthError(code, messages[code] ?? fallback);
}

const post = <T = unknown>(path: string, body: object = {}) =>
  request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const CONFIRMED_PAGE = '/email-confirmed';

export interface BrowserSession {
  id: string;
  userAgent: string | null;
  updatedAt: string;
}

export const authApi = {
  signUp: (name: string, email: string, password: string) =>
    post('/sign-up/email', { name, email, password, callbackURL: CONFIRMED_PAGE }),
  /** Returns whether a two-factor code is needed to finish. */
  signIn: async (email: string, password: string) => {
    const reply = await post<{ twoFactorRedirect?: boolean }>('/sign-in/email', {
      email,
      password,
    });
    return reply.twoFactorRedirect === true;
  },
  signOut: () => post('/sign-out'),
  resendConfirmation: (email: string) =>
    post('/send-verification-email', { email, callbackURL: CONFIRMED_PAGE }),
  requestReset: (email: string) => post('/request-password-reset', { email }),
  resetPassword: (token: string, newPassword: string) =>
    post('/reset-password', { token, newPassword }),
  rename: (name: string) => post('/update-user', { name }),
  changePassword: (currentPassword: string, newPassword: string) =>
    post('/change-password', { currentPassword, newPassword, revokeOtherSessions: true }),
  deleteAccount: (password: string) => post('/delete-user', { password }),
  verifyCode: (code: string) => post('/two-factor/verify-totp', { code }),
  verifyBackupCode: (code: string) => post('/two-factor/verify-backup-code', { code }),
  enableTwoFactor: (password: string) =>
    post<{ totpURI: string; backupCodes: string[] }>('/two-factor/enable', { password }),
  disableTwoFactor: (password: string) => post('/two-factor/disable', { password }),
  sessions: () => request<BrowserSession[]>('/list-sessions', {}),
  currentSession: () =>
    request<{ session: BrowserSession } | null>('/get-session?disableRefresh=true', {}),
  signOutOthers: () => post('/revoke-other-sessions'),
};
