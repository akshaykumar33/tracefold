import { randomInt, randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { type Browser, expect, type Page } from '@playwright/test';

/** Relative to apps/web, where both the server and the tests run. */
export const OUTBOX = path.resolve('../../.data/e2e-outbox');
export const ADDRESS_HEADER = 'x-test-address';
export const PASSWORD = 'correct horse battery';

/** Each person gets an address, because sign-in limits are counted per address. */
export const newContext = (browser: Browser) =>
  browser.newContext({
    extraHTTPHeaders: {
      [ADDRESS_HEADER]: `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`,
    },
  });

export interface Person {
  page: Page;
  email: string;
}

export async function linkFor(email: string, subject: string): Promise<string> {
  let link = '';
  await expect(async () => {
    for (const file of (await readdir(OUTBOX)).reverse()) {
      const text = await readFile(path.join(OUTBOX, file), 'utf8').catch(() => 'null');
      const message = JSON.parse(text) as { to: string; subject: string; text: string } | null;
      if (message?.to !== email || !message.subject.includes(subject)) continue;
      link = /https?:\S+/.exec(message.text)?.[0] ?? '';
      break;
    }
    expect(link).not.toBe('');
  }).toPass({ timeout: 15_000 });
  return link;
}

export async function signUp(browser: Browser, name: string): Promise<Person> {
  const page = await (await newContext(browser)).newPage();
  const email = `${randomUUID()}@example.test`;
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.goto(await linkFor(email, 'Confirm'));
  await expect(page.getByRole('heading', { name: 'Your address is confirmed' })).toBeVisible();
  return { page, email };
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function openMenu(page: Page) {
  await page.getByRole('button', { name: /^Account and workspace/ }).click();
}

export async function signOut(page: Page) {
  await openMenu(page);
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
}

export async function createOrganization(page: Page, name: string) {
  await page.goto('/workspace/new');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Create organization' }).click();
  await expect(page.getByLabel('Workspace name')).toHaveValue(name);
}
