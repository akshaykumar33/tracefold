import { expect, test } from '@playwright/test';
import { openPalette } from '../e2e/checks';
import { createOrganization, signUp } from '../e2e/people';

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
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `public/screenshots/report-${colorScheme}.png` });
    await page.close();
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`captures the command palette in the ${colorScheme} theme`, async ({ browser }) => {
    const { page } = await signUp(browser, 'Priya Raman');
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await createOrganization(page, 'Narrow Gauge');
    await page.goto('/analyze');
    await page.getByRole('button', { name: 'Load an example' }).click();
    await page.getByRole('button', { name: 'Analyze code' }).click();
    await expect(page.getByRole('heading', { name: 'Python report' })).toBeVisible();
    await page.goto('/analyses');
    await openPalette(page);
    await expect(page.getByRole('group', { name: 'Latest reports' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `public/screenshots/palette-${colorScheme}.png` });
  });
}

/** The hero shows this picture where WebGL is slow or missing. */
test('captures the papers', async ({ browser }) => {
  const page = await browser.newPage({
    reducedMotion: 'reduce',
    viewport: { width: 960, height: 960 },
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.addStyleTag({
    content: `
      * { visibility: hidden; background: transparent !important; }
      canvas { visibility: visible; position: fixed !important; inset: 0 !important;
        width: 960px !important; height: 960px !important; }
    `,
  });
  // The fallback has gone once the scene is drawn.
  await expect(page.locator('main canvas')).toHaveAttribute('data-ready', 'true');
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'src/features/home/screens/papers.png', omitBackground: true });
  await page.close();
});
