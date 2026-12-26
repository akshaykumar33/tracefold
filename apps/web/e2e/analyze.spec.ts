import { expect, type Page, test } from '@playwright/test';
import { applyPatch } from 'diff';

const SOURCE = `def is_open(door):
    if door.state in ("open", "ajar"):
        return True
    else:
        return False
`;

async function openSource(page: Page, name: string, content: string) {
  await page.getByLabel('Open file').setInputFiles({
    name,
    mimeType: 'text/plain',
    buffer: Buffer.from(content),
  });
}

async function analyze(page: Page, name = 'door.py', content = SOURCE) {
  await page.goto('/analyze');
  await openSource(page, name, content);
  await page.getByRole('button', { name: 'Analyze code' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /report$/ })).toBeVisible();
}

async function download(page: Page, button: string) {
  const started = page.waitForEvent('download');
  await page.getByRole('button', { name: button }).click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await started).createReadStream()) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString();
}

test('analyzes code, reviews a refactoring and erases the source', async ({ page }) => {
  await page.goto('/analyze');
  await openSource(page, 'door.py', SOURCE);
  await page.getByLabel('AI helped with some lines').check();
  await page.getByLabel('Lines AI helped with').fill('2-3');
  await page.getByRole('button', { name: 'Analyze code' }).click();

  await expect(page.getByRole('heading', { name: 'Python report' })).toBeVisible();
  await expect(page.getByText('2 of 5 lines')).toBeVisible();
  await expect(page.getByText('Not available')).toBeVisible();

  await page.getByRole('button', { name: 'Propose changes' }).click();
  await expect(page.getByText('Your tests. Not run')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Proposed code' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Accept changes' }).click();
  const refactored = await download(page, 'Download file');
  expect(refactored).toContain('return door.state in ("open", "ajar")');
  expect(applyPatch(SOURCE, await download(page, 'Download patch'))).toBe(refactored);

  await page.reload();
  await expect(page.getByText('Accepted. Take the code from here.')).toBeVisible();

  await page.getByRole('button', { name: 'Erase source' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Erase source' }).click();
  await expect(page.getByText('You erased the source.')).toBeVisible();
  await expect(page.getByText('is_open')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Refactor' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Python report' })).toBeFocused();
});

test.describe('refactoring with AI', () => {
  const source = `def total(prices):
    x = sum(prices)
    if x == None:
        return 0
    return x
`;

  async function propose(page: Page, content: string) {
    await page.goto('/analyze');
    await openSource(page, 'prices.py', content);
    await page.getByRole('button', { name: 'Analyze code' }).click();
    await page.getByLabel('Idiomatic with AI').check();
    await expect(page.getByText('This sends your code to Anthropic.')).toBeVisible();
    await page.getByRole('button', { name: 'Propose changes' }).click();
  }

  test('adds confirmed names and descriptions to the rules', async ({ page }) => {
    await propose(page, source);
    await expect(page.getByText('Claude suggested the names')).toBeVisible();
    await expect(page.getByText('Give a variable a clearer name')).toBeVisible();
    await page.getByRole('button', { name: 'Accept changes' }).click();
    expect(await download(page, 'Download file')).toBe(`def total(prices):
    """Add up the prices."""
    amount = sum(prices)
    if amount is None:
        return 0
    return amount
`);
  });

  test('uses the rules alone when the provider fails, and says so', async ({ page }) => {
    await propose(page, `# provider is down\n${source}`);
    await expect(page.getByText('Claude did not give a usable answer')).toBeVisible();
    await page.getByRole('button', { name: 'Accept changes' }).click();
    const output = await download(page, 'Download file');
    expect(output).toContain('if x is None:');
  });
});

test('works with the keyboard alone', async ({ page }) => {
  await page.goto('/analyze');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  const editor = page.getByRole('textbox', { name: /Source code/ });
  await editor.focus();
  await page.keyboard.insertText('x = 1\n');
  await page.keyboard.press('Control+Enter');
  await expect(page.getByRole('heading', { name: 'Python report' })).toBeFocused();

  await page.getByRole('button', { name: 'Erase source' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Erase source' })).toBeFocused();
});

test('marks the selected lines as written with AI', async ({ page }) => {
  await page.goto('/analyze');
  await openSource(page, 'door.py', SOURCE);
  await page.getByLabel('AI helped with some lines').check();
  await page.getByRole('textbox', { name: /Source code/ }).focus();
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.getByRole('button', { name: 'Add selected lines' }).click();
  await expect(page.getByLabel('Lines AI helped with')).toHaveValue('1-2');
});

test('keeps what was typed when a submission is refused', async ({ page }) => {
  await page.goto('/analyze');
  const submit = page.getByRole('button', { name: 'Analyze code' });
  await submit.click();
  await expect(page.getByText('Paste some code or open a file first.')).toBeVisible();

  await openSource(page, 'notes.txt', 'hello');
  await expect(page.getByText('notes.txt is not a supported file type.')).toBeVisible();

  await openSource(page, 'door.py', SOURCE);
  await page.getByLabel('AI helped with some lines').check();
  await page.getByLabel('Lines AI helped with').fill('two');
  await submit.click();
  await expect(page.getByLabel('Lines AI helped with')).toHaveAccessibleDescription(
    'Use line numbers and ranges, such as 3, 10-24.',
  );

  await page.getByLabel('Lines AI helped with').fill('900');
  await expect(page.getByText('The code has only 6 lines.')).toBeVisible();

  await page.getByLabel('Lines AI helped with').fill('2');
  await page.route('**/api/v1/analyses', (route) => route.abort());
  await submit.click();
  await expect(page.getByText('Could not reach Tracefold.')).toBeVisible();
  await page.unroute('**/api/v1/analyses');
  await submit.click();
  await expect(page.getByText('1 of 5 lines')).toBeVisible();
});

test('explains code that does not parse', async ({ page }) => {
  await analyze(page, 'broken.py', 'def broken(:\n    pass\n');
  await expect(page.getByText('Syntax error near line 1')).toBeVisible();
  await page.getByRole('button', { name: 'Propose changes' }).click();
  await expect(page.getByText('This code could not be parsed')).toBeVisible();
});

test('says that TypeScript has no refactoring', async ({ page }) => {
  await analyze(page, 'door.ts', 'export const isOpen = (state: string) => state === "open";\n');
  await expect(page.getByRole('heading', { name: 'TypeScript report' })).toBeVisible();
  await expect(page.getByText('Refactoring is available for Python only.')).toBeVisible();
});

test('does not show a report to anyone else', async ({ page, browser }) => {
  await analyze(page);
  const stranger = await browser.newContext();
  const other = await stranger.newPage();
  await other.goto(page.url());
  await expect(other.getByRole('heading', { name: 'This report is not available' })).toBeVisible();
  await stranger.close();
});
