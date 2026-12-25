import { expect, test } from '@playwright/test';

/**
 * Recreates the landing page images from the running product. Run it with
 * `pnpm --filter @tracefold/web screenshots` after changing the report.
 */
for (const colorScheme of ['light', 'dark'] as const) {
  test(`captures the report in the ${colorScheme} theme`, async ({ browser }) => {
    const page = await browser.newPage({
      colorScheme,
      viewport: { width: 1280, height: 860 },
      deviceScaleFactor: 1.5,
    });
    await page.goto('/analyze');
    await page.getByRole('button', { name: 'Load an example' }).click();
    await page.getByLabel('AI helped with some lines').check();
    await page.getByLabel('Lines AI helped with').fill('13-26');
    await page.getByRole('button', { name: 'Analyze code' }).click();
    // The analyzer shows the same code, so wait for the report first.
    await expect(page.getByRole('heading', { name: 'Python report' })).toBeVisible();
    await expect(page.locator('.view-lines')).toContainText('can_publish');
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `public/screenshots/report-${colorScheme}.png` });
    await page.close();
  });
}
