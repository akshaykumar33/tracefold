import { expect, test } from '@playwright/test';
import { expectAccessible, expectNoSidewaysScroll, openPalette } from './checks';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  // Once this works, the demos respond too.
  const field = await openPalette(page);
  await page.keyboard.press('Escape');
  await expect(field).toBeHidden();
});

test('counts the lines that are declared, by keyboard and mouse', async ({ page }) => {
  const lines = page.getByRole('group', { name: 'Lines written with help from AI' });
  const line = (number: number) => lines.getByRole('button', { name: new RegExp(`^${number} `) });
  const declared = lines.getByRole('button', { pressed: true });
  await expect(declared).toHaveCount(4);

  await page.getByRole('button', { name: 'Clear the marks' }).click();
  await expect(declared).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Clear the marks' })).toBeDisabled();

  await line(20).press('Space');
  await expect(declared).toHaveCount(1);
  await line(20).press('Enter');
  await expect(declared).toHaveCount(0);

  await line(14).click();
  await expect(declared).toHaveCount(1);
  await line(14).click();
  await expect(declared).toHaveCount(0);

  await line(16).hover();
  await page.mouse.down();
  await line(17).hover();
  await line(18).hover();
  await page.mouse.up();
  await expect(declared).toHaveCount(3);
});

test('shows which checks ran on the example refactoring', async ({ page }) => {
  const checks = page.getByRole('list', { name: 'Checks on the proposal' });
  await expect(checks.getByText('Waiting')).toHaveCount(6);
  await page.getByRole('button', { name: 'Simplify this' }).click();
  await expect(checks.getByText('Passed')).toHaveCount(3);
  await expect(checks.getByText('Not run')).toHaveCount(3);
  await expect(page.getByRole('region', { name: 'Example code' })).not.toContainText('return True');
  await page.getByRole('button', { name: 'Show the original' }).click();
  await expect(checks.getByText('Waiting')).toHaveCount(6);
});

test('explains each layer of evidence', async ({ page }) => {
  await page.getByRole('radio', { name: 'Together' }).press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Source' })).toBeChecked();
  await expect(page.getByText('It is parsed and never run.')).toBeVisible();
});

test.describe('by touch', () => {
  test.use({ hasTouch: true });

  test('declares the line that was tapped', async ({ page }) => {
    const lines = page.getByRole('group', { name: 'Lines written with help from AI' });
    await lines.getByRole('button', { name: /^20 / }).tap();
    await expect(lines.getByRole('button', { pressed: true })).toHaveCount(5);
  });
});

test('shows each screen of the product', async ({ page }) => {
  const picture = page.getByRole('img', { name: /screen in Tracefold$/ });
  await expect(picture).toHaveAccessibleName('The report screen in Tracefold');
  await page.getByRole('group', { name: 'Screen to look at' }).getByText('Refactoring').click();
  await expect(picture).toHaveAccessibleName('The refactoring screen in Tracefold');
  await expect
    .poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
});

test('opens the pages from the menu on a small screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoSidewaysScroll(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expectAccessible(page);
  const menu = page.getByRole('navigation', { name: 'Main' });
  await menu.getByRole('link', { name: 'Pricing' }).click();
  await expect(page).toHaveURL('/pricing');
  await expect(menu).toBeHidden();
});
