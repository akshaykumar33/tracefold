import { expect, test } from '@playwright/test';
import { expectAccessible, expectNoSidewaysScroll, openPalette } from './checks';
import { createOrganization, signUp } from './people';

test('goes anywhere with the keyboard', async ({ page }) => {
  await page.goto('/pricing');
  const field = await openPalette(page);
  await expectAccessible(page);
  await field.fill('nowhere');
  await expect(page.getByText('Nothing matches.')).toBeVisible();
  await field.fill('');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const selected = page.getByRole('dialog').getByRole('option', { selected: true });
  await expect(selected).toContainText('Languages');
  await field.fill('mode dark');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();

  await page.keyboard.press('Control+k');
  await expect(field).toHaveValue('');
  // What was used last comes first.
  await expect(selected).toContainText('Use the dark theme');
  await expect(selected).toContainText('Current');
  await field.fill('lang');
  await expect(selected).toContainText('Languages');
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

test('finds reports and single settings', async ({ browser }) => {
  const { page } = await signUp(browser, 'Ines Duarte');
  await createOrganization(page, 'Tin Roof');
  await page.goto('/analyze');
  await page.getByRole('button', { name: 'Load an example' }).click();
  await page.getByRole('button', { name: 'Analyze code' }).click();
  await expect(page.getByRole('heading', { name: 'Python report' })).toBeVisible();
  const report = page.url();

  await page.goto('/pricing');
  let field = await openPalette(page);
  await expect(page.getByRole('group', { name: 'Latest reports' })).toContainText('5 findings');
  await expectAccessible(page);
  await field.fill('python rep');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(report);

  field = await openPalette(page);
  await field.fill('add member');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Invite someone' })).toBeInViewport();
});
