import { randomInt } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { choose, expectAccessible, expectNoSidewaysScroll } from './checks';
import { ADDRESS_HEADER, signUp } from './people';

test('creates a key for a program, sees it used and revokes it', async ({ browser, request }) => {
  const { page } = await signUp(browser, 'Kim');
  await page.goto('/workspace');
  await page.getByLabel('Key name').fill('Build server');
  await choose(page, page.getByLabel('Access'), 'Read, submit');
  await page.getByRole('button', { name: 'Create key' }).click();
  const secret = page.getByText(/^tracefold_[\w-]{43}$/);
  await expect(secret).toBeVisible();
  const key = await secret.innerText();
  await page.setViewportSize({ width: 320, height: 800 });
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  const submit = () =>
    request.post('/api/v1/analyses', {
      headers: {
        Authorization: `Bearer ${key}`,
        [ADDRESS_HEADER]: `10.${randomInt(256)}.${randomInt(256)}.9`,
      },
      data: { language: 'python', source: 'x = 1\n' },
    });
  expect((await submit()).status()).toBe(202);

  await page.reload();
  const row = page.getByRole('list', { name: 'API keys' }).getByRole('listitem');
  await expect(row).toContainText('Last used on');
  await expect(secret).toHaveCount(0);

  await row.getByRole('button', { name: 'Revoke Build server' }).click();
  await page.getByRole('button', { name: 'Revoke key' }).click();
  await expect(row).toHaveCount(0);
  await expect(page.getByText('revoked the API key Build server')).toBeVisible();
  expect((await submit()).status()).toBe(401);
});
