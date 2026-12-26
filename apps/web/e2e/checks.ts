import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    // Base UI's own markers at the edges of a menu. They pass the focus on as soon as they get it.
    .exclude('[data-base-ui-focus-guard]')
    .analyze();
  expect(
    violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) })),
  ).toEqual([]);
}

export const expectNoSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);

/** Picks an option by the start of its text, which may go on with a hint. */
export async function choose(page: Page, select: Locator, option: string) {
  await select.click();
  await page.getByRole('option', { name: new RegExp(`^${option}`) }).click();
  await expect(select).toContainText(option);
}

/**
 * Opens the command palette, and returns its field. The page can finish loading
 * before React listens to the keyboard, so an early key press may be lost.
 */
export async function openPalette(page: Page) {
  const field = page.getByRole('combobox', { name: 'Go to a page or action' });
  await expect(async () => {
    await page.keyboard.press('Control+k');
    await expect(field).toBeFocused({ timeout: 1000 });
  }).toPass();
  return field;
}
