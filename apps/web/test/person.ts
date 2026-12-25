import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { type Me, meSchema } from '@tracefold/contracts';
import { expect, vi } from 'vitest';
import { GET as authGet, POST as authPost } from '@/app/api/auth/[...all]/route';
import { GET as getMe } from '@/app/api/v1/me/route';
import { env } from '@/server/env';
import { Visitor } from './visitor';

export const PASSWORD = 'correct horse battery';

/** Someone with an account, driven only through the public endpoints. */
export class Person extends Visitor {
  readonly email = `${randomUUID()}@example.test`;

  auth(path: string, body: object, headers?: Record<string, string>) {
    const options = { method: 'POST', path: `/api/auth${path}`, body };
    return this.call(authPost, { ...options, ...(headers && { headers }) });
  }

  signUp(email = this.email) {
    return this.auth('/sign-up/email', { name: 'Test person', email, password: PASSWORD });
  }

  signIn(password = PASSWORD) {
    return this.auth('/sign-in/email', { email: this.email, password });
  }

  /** Waits for an email and returns the link in it. */
  async linkFrom(subject: string): Promise<string> {
    const directory = env().EMAIL_OUTBOX;
    return vi.waitFor(
      async () => {
        for (const file of (await readdir(directory)).reverse()) {
          const text = await readFile(path.join(directory, file), 'utf8');
          const message = JSON.parse(text) as { to: string; subject: string; text: string };
          if (message.to !== this.email || !message.subject.includes(subject)) continue;
          return /https?:\S+/.exec(message.text)?.[0] ?? '';
        }
        throw new Error(`No email about "${subject}" yet.`);
      },
      { timeout: 5_000 },
    );
  }

  async confirmEmail() {
    const url = new URL(await this.linkFrom('Confirm'));
    return this.call(authGet, { path: url.pathname + url.search });
  }

  async me(): Promise<Me> {
    return meSchema.parse(await (await this.call(getMe)).json());
  }

  get id(): Promise<string> {
    return this.me().then(({ user }) => user?.id ?? '');
  }

  static async signedIn(): Promise<Person> {
    const person = new Person();
    expect((await person.signUp()).status).toBe(200);
    await person.confirmEmail();
    return person;
  }
}
