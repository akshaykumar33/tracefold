import { expect, type Page, test } from '@playwright/test';
import { totp } from '../test/totp';
import { choose, expectAccessible, expectNoSidewaysScroll } from './checks';
import {
  createOrganization,
  linkFor,
  newContext,
  openMenu,
  PASSWORD,
  signIn,
  signOut,
  signUp,
} from './people';

async function analyzeExample(page: Page) {
  await page.goto('/analyze');
  await page.getByRole('button', { name: 'Load an example' }).click();
  await page.getByRole('button', { name: 'Analyze code' }).click();
  await expect(page.getByRole('heading', { name: 'Python report' })).toBeVisible();
}

test('keeps work done before signing up', async ({ browser }) => {
  const page = await (await newContext(browser)).newPage();
  await analyzeExample(page);
  const report = page.url();
  await page.getByRole('link', { name: 'Create an account to keep it' }).click();
  await expect(page.getByRole('heading', { name: 'Create an account' })).toBeVisible();

  const email = `${crypto.randomUUID()}@example.test`;
  await page.getByLabel('Name').fill('Ines Duarte');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(`We sent a link to ${email}`)).toBeVisible();

  await page.goto('/sign-in');
  await signIn(page, email);
  await expect(page.getByText('Confirm your email address first')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send the link again' })).toBeVisible();

  await page.goto(await linkFor(email, 'Confirm'));
  await page.getByRole('link', { name: 'See your reports' }).click();
  await page.getByRole('link', { name: /^Python/ }).click();
  await expect(page).toHaveURL(report);
  await expect(page.getByRole('heading', { name: 'Python report' })).toBeVisible();

  await signOut(page);
  await page.goto(report);
  await expect(page.getByRole('heading', { name: 'This report is not available' })).toBeVisible();
});

test('resets a forgotten password', async ({ browser }) => {
  const { page, email } = await signUp(browser, 'Tomas Reyes');
  await signOut(page);
  await page.getByRole('link', { name: 'Sign in' }).click();
  await signIn(page, email, 'not the password');
  await expect(page.getByText('That email and password do not match.')).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveValue(email);

  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
  const link = await linkFor(email, 'Reset');
  await page.goto(link);
  await page.getByLabel('New password').fill('a different long password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
  await signIn(page, email, 'a different long password');
  await expect(page.getByRole('heading', { name: 'Reports', exact: true })).toBeVisible();

  await page.goto('/reset-password');
  await expect(page.getByText('This link is incomplete')).toBeVisible();
  await page.goto(link);
  await page.getByLabel('New password').fill('yet another long password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('This link was already used or has expired.')).toBeVisible();
});

test('signs in with a second factor', async ({ browser }) => {
  const { page, email } = await signUp(browser, 'Mei Tanaka');
  await page.goto('/account');
  const section = page.locator('section', { hasText: 'Two-factor sign-in' });
  await section.getByLabel('Current password').fill(PASSWORD);
  await section.getByRole('button', { name: 'Set up' }).click();
  const secret = await section.locator('code').innerText();
  const code = () => totp(`otpauth://totp/x?secret=${secret}`);
  const backup = await section.getByRole('listitem').first().innerText();
  await expect(section.getByRole('img', { name: /QR code/ })).toBeVisible();
  await expectAccessible(page);
  await section.getByLabel('Code from your app').fill(code());
  await section.getByRole('button', { name: 'Turn on' }).click();
  await expect(section.getByRole('button', { name: 'Turn off' })).toBeVisible();

  await signOut(page);
  await page.goto('/sign-in?next=/account');
  await signIn(page, email);
  await page.getByLabel('Code from your authenticator app').fill('000000');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('That code is not right.')).toBeVisible();
  await page.getByLabel('Code from your authenticator app').fill(code());
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();

  await signOut(page);
  await page.goto('/sign-in');
  await signIn(page, email);
  await page.getByRole('button', { name: 'Use a backup code' }).click();
  await page.getByLabel('Backup code').fill(backup);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Reports', exact: true })).toBeVisible();
});

test('shares reports with a team according to roles', async ({ browser }) => {
  const [owner, guest] = await Promise.all([
    signUp(browser, 'Amara Okafor'),
    signUp(browser, 'Jonas Lindqvist'),
  ]);
  await createOrganization(owner.page, 'Harbor Tools');
  await analyzeExample(owner.page);
  const report = owner.page.url();

  await owner.page.goto('/workspace');
  await owner.page.getByLabel('Email').fill(guest.email);
  await choose(
    owner.page,
    owner.page.getByRole('combobox', { name: 'Role', exact: true }),
    'Viewer',
  );
  await owner.page.getByRole('button', { name: 'Send invitation' }).click();
  await expect(owner.page.getByText('Invitation sent.')).toBeVisible();
  await expect(owner.page.getByRole('heading', { name: 'Waiting for an answer' })).toBeVisible();
  await expectAccessible(owner.page);

  // Signing in must lead back to the invitation.
  await signOut(guest.page);
  await guest.page.goto(await linkFor(guest.email, 'Join'));
  await expect(guest.page.getByRole('heading', { name: 'Join Harbor Tools' })).toBeVisible();
  await guest.page.getByRole('link', { name: 'Sign in to join' }).click();
  await signIn(guest.page, guest.email);
  await guest.page.getByRole('button', { name: 'Join workspace' }).click();
  await expect(guest.page.getByText('In Harbor Tools', { exact: true })).toBeVisible();

  await guest.page.goto(report);
  await expect(guest.page.getByRole('heading', { name: 'Python report' })).toBeVisible();
  await expect(guest.page.getByRole('button', { name: 'Erase source' })).toHaveCount(0);
  await expect(guest.page.getByRole('button', { name: 'Propose changes' })).toHaveCount(0);
  await guest.page.goto('/analyze');
  await expect(guest.page.getByText('You cannot submit code here')).toBeVisible();
  await expect(guest.page.getByRole('button', { name: 'Analyze code' })).toBeDisabled();

  await owner.page.reload();
  await choose(owner.page, owner.page.getByLabel('Role of Jonas Lindqvist'), 'Developer');
  await expect(owner.page.getByText('changed Jonas Lindqvist from Viewer to')).toBeVisible();
  await guest.page.goto(report);
  await expect(guest.page.getByRole('button', { name: 'Propose changes' })).toBeVisible();

  await owner.page.getByRole('button', { name: 'Remove Jonas Lindqvist' }).click();
  await owner.page.getByRole('button', { name: 'Remove member' }).click();
  await expect(owner.page.getByLabel('Role of Jonas Lindqvist')).toHaveCount(0);
  await guest.page.goto(report);
  await expect(
    guest.page.getByRole('heading', { name: 'This report is not available' }),
  ).toBeVisible();
});

test('switches workspaces and deletes them', async ({ browser }) => {
  const { page } = await signUp(browser, 'Farid Haddad');
  await analyzeExample(page);
  await createOrganization(page, 'Quay Works');
  await page.goto('/analyses');
  await expect(page.getByRole('heading', { name: 'No reports yet' })).toBeVisible();

  await openMenu(page);
  await page.getByRole('menuitemradio', { name: 'Personal' }).click();
  await expect(page.getByRole('link', { name: /^Python/ })).toBeVisible();

  await openMenu(page);
  await page.getByRole('menuitemradio', { name: 'Quay Works' }).click();
  await expect(page.getByText('In Quay Works')).toBeVisible();
  await page.goto('/workspace');
  await page.getByRole('button', { name: 'Leave Quay Works' }).click();
  await page.getByRole('button', { name: 'Leave workspace' }).click();
  await expect(page.getByText('You are still a member')).toBeVisible();
  await page.getByRole('button', { name: 'Stay' }).click();
  await page.getByRole('button', { name: 'Delete workspace' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete workspace' }).click();
  await expect(page.getByRole('link', { name: /^Python/ })).toBeVisible();

  await page.goto('/account');
  await page.getByRole('button', { name: 'Delete account' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Current password').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Delete account' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`signed-in pages are accessible and fit in the ${colorScheme} theme`, async ({
    browser,
  }) => {
    const { page } = await signUp(browser, 'Priya Raman');
    await page.emulateMedia({ colorScheme });
    await createOrganization(page, 'Narrow Gauge');
    await analyzeExample(page);
    for (const path of ['/analyses', '/account', '/workspace', '/workspace/new']) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(path, { waitUntil: 'networkidle' });
      await expectAccessible(page);
      await page.setViewportSize({ width: 320, height: 640 });
      await expectNoSidewaysScroll(page);
    }
    await openMenu(page);
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /^Account and workspace/ })).toBeFocused();
  });
}

test('a form cannot put a password in the address before the page is ready', async ({
  browser,
}) => {
  const page = await (await newContext(browser)).newPage();
  // As on a connection that drops the scripts but not the page.
  await page.route('**/_next/static/**/*.js', (route) => route.abort());
  for (const path of ['/sign-up', '/sign-in']) {
    await page.goto(path);
    await page.getByLabel('Email').fill('someone@example.test');
    await page.getByLabel('Password').fill('correct horse battery');
    await page.getByLabel('Password').press('Enter');
    await expect(page.locator('main form button[type=submit]')).toBeDisabled();
    await expect(page.locator('main form')).toHaveAttribute('method', 'post');
    expect(new URL(page.url()).search).toBe('');
  }
});
