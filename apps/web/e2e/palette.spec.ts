import { expect, test } from '@playwright/test';
import { expectAccessible, expectNoSidewaysScroll } from './checks';
import { createOrganization, signUp } from './people';

test('goes anywhere with the keyboard', async ({ page }) => {
  await page.goto('/pricing');
  await page.keyboard.press('Control+k');
  const field = page.getByRole('combobox', { name: 'Go to a page or action' });
  await expect(field).toBeFocused();
  await expectAccessible(page);
  await field.fill('nowhere');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await field.fill('dark');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByLabel('Theme')).toHaveValue('dark');

  await page.keyboard.press('Control+k');
  await expect(field).toHaveValue('');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('dialog').getByRole('option', { selected: true })).toContainText(
    'Languages',
  );
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Supported languages' })).toBeVisible();
  await expect(field).toBeHidden();
});

test('leaves the code editor its own shortcuts', async ({ page }) => {
  await page.goto('/analyze');
  await page.locator('.monaco-editor').first().click();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('combobox', { name: 'Go to a page or action' })).toBeHidden();
});

test('switches workspaces, also from a small screen', async ({ browser }) => {
  const { page } = await signUp(browser, 'Lena');
  await createOrganization(page, 'A rather long name for a workspace');
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Go to a page or action' }).click();
  await expectNoSidewaysScroll(page);
  await page.getByRole('option', { name: 'Switch to Personal' }).click();
  await expect(page.getByRole('button', { name: /^Account and workspace/ })).toHaveText(/Personal/);
  await page.getByRole('button', { name: 'Go to a page or action' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Go to a page or action' })).toBeFocused();
});
