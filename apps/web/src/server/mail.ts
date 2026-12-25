import 'server-only';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTransport } from 'nodemailer';
import { env } from './env';
import { describeError, log } from './log';

interface Message {
  to: string;
  subject: string;
  text: string;
}

async function deliver(message: Message): Promise<void> {
  const { SMTP_URL, EMAIL_FROM, EMAIL_OUTBOX } = env();
  if (SMTP_URL) {
    const transport = createTransport(SMTP_URL, { from: EMAIL_FROM });
    await transport.sendMail(message);
    return;
  }
  await mkdir(EMAIL_OUTBOX, { recursive: true });
  const file = path.join(EMAIL_OUTBOX, `${Date.now()}-${randomUUID()}.json`);
  await writeFile(file, JSON.stringify(message, null, 2));
}

/**
 * Sends after the response, so its timing does not reveal whether an address
 * has an account. The person can always ask for the message again.
 */
export function sendMail(message: Message): void {
  deliver(message).catch((error: unknown) => log('error', 'email_failed', describeError(error)));
}

const link = (address: string, sentence: string) => `${sentence}\n\n${address}\n`;

export const verificationEmail = (to: string, url: string): Message => ({
  to,
  subject: 'Confirm your email address',
  text: `${link(url, 'Open this link to confirm your address and finish signing up for Tracefold.')}
It works for one hour. If you did not sign up, ignore this message.\n`,
});

export const passwordResetEmail = (to: string, url: string): Message => ({
  to,
  subject: 'Reset your password',
  text: `${link(url, 'Open this link to choose a new Tracefold password.')}
It works once, for one hour. If you did not ask for it, ignore this message. Your password has not changed.\n`,
});

export const existingAccountEmail = (to: string): Message => ({
  to,
  subject: 'You already have an account',
  text: `${link(`${env().APP_URL}/sign-in`, 'Someone tried to sign up for Tracefold with this address, which already has an account. If it was you, sign in here.')}
If it was not you, there is nothing to do.\n`,
});

export const invitationEmail = (to: string, workspace: string, url: string): Message => ({
  to,
  subject: `Join ${workspace} on Tracefold`,
  text: `${link(url, `You have been invited to the workspace "${workspace}".`)}
The link works for 7 days, for this address only.\n`,
});
