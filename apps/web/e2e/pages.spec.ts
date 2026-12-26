import { expect, type Page, test } from '@playwright/test';
import { expectAccessible, expectNoSidewaysScroll } from './checks';

const pages = [
  ...['/', '/analyze', '/languages', '/methodology', '/pricing', '/docs/api', '/missing'],
  ...['/sign-in', '/sign-up', '/forgot-password', '/reset-password', '/email-confirmed'],
  ...['/email-confirmed?error=token_expired', '/invitation', '/analyses', '/account'],
];

async function openReport(page: Page) {
  await page.goto('/analyze');
  await page.getByRole('button', { name: 'Load an example' }).click();
  await page.getByLabel('AI helped with some lines').check();
  await page.getByLabel('Lines AI helped with').fill('13-16');
  await page.getByRole('button', { name: 'Analyze code' }).click();
  await expect(page.getByRole('heading', { name: 'Python report' })).toBeVisible();
  await page.getByText('Idiomatic', { exact: true }).click();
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
  await page.getByRole('group', { name: 'Theme' }).getByText('Dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked();
});

test('only allows scripts that carry the nonce', async ({ request }) => {
  const [first, second] = await Promise.all([request.get('/'), request.get('/')]);
  const policy = first.headers()['content-security-policy'];
  expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
  expect(policy).not.toBe(second.headers()['content-security-policy']);
});

test('switches the theme from the header', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Appearance' }).click();
  const themes = page.getByRole('group', { name: 'Appearance' });
  await expectAccessible(page);
  await themes.getByText('Dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.keyboard.press('Escape');
  await expect(themes).toBeHidden();
});

test('chooses a language with the keyboard, and opens a dropped file', async ({ page }) => {
  await page.goto('/analyze');
  const language = page.getByRole('combobox', { name: 'Language' });
  await language.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.type('Typ');
  await page.keyboard.press('Enter');
  await expect(language).toContainText('TypeScript');
  await expect(language).toBeFocused();

  const file = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(['answer = 42\n'], 'dropped.py'));
    return data;
  });
  await page.getByText('Paste code, or drop a file here').waitFor();
  await page.locator('.monaco-editor').first().dispatchEvent('drop', { dataTransfer: file });
  await expect(page.locator('.view-lines')).toContainText('answer');
  await expect(language).toContainText('Python');
});
