import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const pages = ['/', '/analyze', '/languages', '/methodology', '/missing'];

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })),
  ).toEqual([]);
}

const expectNoSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);

async function openReport(page: Page) {
  await page.goto('/analyze');
  await page.getByRole('button', { name: 'Load an example' }).click();
  await page.getByLabel('AI helped with some lines').check();
  await page.getByLabel('Lines AI helped with').fill('13-16');
  await page.getByRole('button', { name: 'Analyze code' }).click();
  await expect(page.getByRole('heading', { name: 'Python report' })).toBeVisible();
  await page.getByText('Idiomatic').click();
  await page.getByRole('button', { name: 'Propose changes' }).click();
  await expect(page.getByRole('button', { name: 'Accept changes' })).toBeVisible();
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    for (const path of pages) {
      test(`${path} is accessible and logs no errors`, async ({ page }) => {
        const errors: string[] = [];
        page.on('console', (message) => {
          if (message.type() === 'error') errors.push(message.text());
        });
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(path, { waitUntil: 'networkidle' });
        await expectAccessible(page);
        expect(errors.filter((text) => path !== '/missing' || !text.includes('404'))).toEqual([]);
      });
    }

    test('the report is accessible', async ({ page }) => {
      await openReport(page);
      await expectAccessible(page);
    });
  });
}

test.describe('on a narrow screen', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });

  for (const path of pages) {
    test(`${path} does not scroll sideways`, async ({ page }) => {
      await page.goto(path);
      await expectNoSidewaysScroll(page);
    });
  }

  test('the whole flow fits', async ({ page }) => {
    await openReport(page);
    await expectNoSidewaysScroll(page);
  });
});

test('remembers the chosen theme', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Theme').selectOption('dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByLabel('Theme')).toHaveValue('dark');
});

test('only allows scripts that carry the nonce', async ({ request }) => {
  const [first, second] = await Promise.all([request.get('/'), request.get('/')]);
  const policy = first.headers()['content-security-policy'];
  expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
  expect(policy).not.toBe(second.headers()['content-security-policy']);
});
