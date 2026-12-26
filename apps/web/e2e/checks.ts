import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

/** Text that is still fading in has less contrast than it will have. */
async function finishTransitions(page: Page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  // Asked again each time, because an animation can be dropped without ever finishing.
  await page.waitForFunction(
    () =>
      !document
        .getAnimations()
        .some(
          ({ playState, timeline, effect }) =>
            playState === 'running' &&
            timeline instanceof DocumentTimeline &&
            effect?.getComputedTiming().endTime !== Infinity,
        ),
    undefined,
    { polling: 100, timeout: 10_000 },
  );
}

export async function expectAccessible(page: Page) {
  // Further down, the header covers part of a control, which then counts as too small.
  await page.evaluate(() => window.scrollTo(0, 0));
  await finishTransitions(page);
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
