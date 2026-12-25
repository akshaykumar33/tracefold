import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, expectNoSidewaysScroll } from './checks';
import { createOrganization, signUp } from './people';

async function submitExample(page: Page) {
  await page.goto('/analyze');
  await page.getByRole('button', { name: 'Load an example' }).click();
  await page.getByRole('button', { name: 'Analyze code' }).click();
}

test('says what is left without an account, and why the next one is refused', async ({ page }) => {
  await page.goto('/analyze');
  await expect(page.getByText('3 of 3 analyses left today.')).toBeVisible();
  for (let used = 0; used < 3; used += 1) {
    await submitExample(page);
    await expect(page.getByRole('heading', { name: 'Python report' })).toBeVisible();
  }
  await submitExample(page);
  const alert = page.getByRole('alert').filter({ hasText: 'Your code was not submitted' });
  await expect(alert).toContainText('You have used all 3 analyses for today.');
  await expect(page.getByText('0 of 3 analyses left today.')).toBeVisible();
  await expectAccessible(page);
  await alert.getByRole('link', { name: 'Compare plans' }).click();
  await expect(page.getByRole('heading', { name: 'Pricing' })).toBeVisible();
});

test('shows a workspace its plan and refuses a fourth seat in a trial', async ({ browser }) => {
  const { page } = await signUp(browser, 'Noor Haidari');
  await createOrganization(page, 'Tideline');
  const plan = page.locator('section', { hasText: 'What everyone in this workspace shares.' });
  await expect(plan.getByText('Trial', { exact: true })).toBeVisible();
  await expect(plan.getByText('1 of 3')).toBeVisible();

  for (const taken of [2, 3]) {
    await page.getByLabel('Email').fill(`${crypto.randomUUID()}@example.test`);
    await page.getByRole('button', { name: 'Send invitation' }).click();
    await expect(plan.getByText(`${taken} of 3`)).toBeVisible();
  }
  await page.getByLabel('Email').fill(`${crypto.randomUUID()}@example.test`);
  await page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(page.getByText(/All 3 seats of this workspace are taken/)).toBeVisible();
  await expectAccessible(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoSidewaysScroll(page);
});
