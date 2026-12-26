import { expect, type Page, test } from '@playwright/test';
import { choose, openPalette } from '../e2e/checks';
import { createOrganization, signUp } from '../e2e/people';

test.use({ deviceScaleFactor: 1.5 });
test.setTimeout(150_000);

const HEADER = 64;
const sizes = [
  { suffix: '', width: 1280, height: 800 },
  { suffix: '-phone', width: 390, height: 700 },
];
const others = [
  {
    language: 'TypeScript TSX',
    code: 'export const first = (list: string[]) => {\n  if (list.length == 0) {\n    return null;\n  }\n  return list[0];\n};\n',
  },
  { language: 'JavaScript JSX', code: 'export const total = (a, b) => a + b;\n' },
  {
    language: 'JavaScript JSX',
    code: 'export const Total = ({ sum }) => <strong>{sum}</strong>;\n',
  },
  {
    language: 'Python',
    code: 'def total(prices, tax={}):\n    try:\n        return sum(prices)\n    except:\n        return None\n',
  },
];

/** Without the site header, which the landing page already shows. */
async function capture(page: Page, name: string, scheme: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  for (const { suffix, width, height } of sizes) {
    await page.setViewportSize({ width, height: height + HEADER });
    // The editor lays itself out again after a resize.
    await page.waitForTimeout(700);
    await page.evaluate((isRefactoring) => {
      const headings = [...document.querySelectorAll('h2')];
      const heading = headings.find(({ textContent }) => textContent === 'Refactor');
      const top = heading ? heading.getBoundingClientRect().top + scrollY - 96 : 0;
      scrollTo({ top: isRefactoring ? top : 0, behavior: 'instant' });
    }, name === 'refactoring');
    await page.waitForTimeout(500);
    await page.screenshot({
      path: `src/features/home/screens/${name}-${scheme}${suffix}.png`,
      // A blurred backdrop is mirrored along a cut edge, so this one keeps the header.
      clip: { x: 0, y: name === 'search' ? 0 : HEADER, width, height },
    });
  }
  await page.setViewportSize({ width: 1280, height: 864 });
}

for (const scheme of ['light', 'dark'] as const) {
  test(`captures the screens in the ${scheme} theme`, async ({ browser }) => {
    const { page } = await signUp(browser, 'Priya Raman');
    await page.setViewportSize({ width: 1280, height: 864 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await createOrganization(page, 'Narrow Gauge');
    for (const { language, code } of others) {
      await page.goto('/analyze');
      await choose(page, page.getByRole('combobox', { name: 'Language' }), language);
      await page.locator('.monaco-editor').first().click();
      await page.keyboard.insertText(code);
      await page.getByRole('button', { name: 'Analyze code' }).click();
      await expect(page.getByRole('heading', { name: `${language} report` })).toBeVisible();
    }
    await page.goto('/analyze');
    await page.getByRole('button', { name: 'Load an example' }).click();
    await page.getByLabel('AI helped with some lines').check();
    await page.getByLabel('Lines AI helped with').fill('13-26');
    await page.getByRole('button', { name: 'Analyze code' }).click();
    await expect(page.getByRole('heading', { name: 'Python report' })).toBeVisible();
    await expect(page.locator('.view-lines')).toContainText('can_publish');
    await capture(page, 'report', scheme);

    await page.getByRole('button', { name: 'Propose changes' }).click();
    await expect(page.getByRole('textbox', { name: 'Proposed code' })).toHaveCount(1);
    await capture(page, 'refactoring', scheme);

    await page.goto('/analyses');
    await expect(page.getByText('5 findings')).toBeVisible();
    await capture(page, 'history', scheme);

    await openPalette(page);
    await expect(page.getByRole('group', { name: 'Latest reports' })).toBeVisible();
    await capture(page, 'search', scheme);
  });
}
