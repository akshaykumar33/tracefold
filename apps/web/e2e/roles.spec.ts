import { expect, test } from '@playwright/test';
import { choose, expectAccessible, expectNoSidewaysScroll } from './checks';
import { createOrganization, signUp } from './people';

test('defines a role, offers it in invitations and changes it', async ({ browser }) => {
  const { page } = await signUp(browser, 'Noor');
  await createOrganization(page, 'Night Shift');
  await page.getByRole('button', { name: 'New role' }).click();
  await page.getByLabel('Role name').fill('Code auditor');
  await page.getByLabel('Accept or reject refactorings').check();
  // What it needs is ticked along with it, and cannot be taken away.
  const readSource = page.getByLabel('Read source code');
  await expect(readSource).toBeChecked();
  await expect(readSource).toBeDisabled();
  await page.getByRole('button', { name: 'Create role' }).click();
  const row = page.getByRole('list', { name: 'Your roles' }).getByRole('listitem');
  await expect(row).toContainText('Read reports, Read source code, Accept or reject refactorings');
  await expect(row).toContainText('0 members');

  await choose(page, page.getByRole('combobox', { name: 'Role', exact: true }), 'Code auditor');
  await expect(page.locator('#role-summary')).toContainText('Accept or reject refactorings');

  await row.getByRole('button', { name: 'Edit Code auditor' }).click();
  await row.getByLabel('See the activity log').check();
  await expectAccessible(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await expectNoSidewaysScroll(page);
  await row.getByRole('button', { name: 'Save role' }).click();
  await expect(row).toContainText('See the activity log');
  await expect(page.getByText('changed the role Code auditor')).toBeVisible();

  await row.getByRole('button', { name: 'Delete Code auditor' }).click();
  await page.getByRole('button', { name: 'Delete role' }).click();
  await expect(row).toHaveCount(0);
});
