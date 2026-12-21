import { expect, type BrowserContext, type Page } from '@playwright/test';
import { updateExtension } from './browser';
import { test, openManager, webAuth } from './extension';
import { suggestion } from './mock';
import { stopWorker, countMessages } from './worker';

const email = (page: Page) => page.getByLabel('Email', { exact: true });
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name });
const second = 'violet@example.test';

test('expired session shows sign-in instructions', async ({ extension }) => {
  extension.account.expired = true;
  const popup = await extension.openPopup();
  await expect(
    popup.getByText('Sign in to iCloud', { exact: true })
  ).toBeVisible();
  await expect(popup.getByRole('link', { name: 'Help' })).toHaveAttribute(
    'href',
    /userguide.html$/
  );
  await expect.soft(popup.locator('body')).toHaveScreenshot('signed-out.png');
});

test.describe('signed-out installation', () => {
  test.use({ startSignedOut: true });
  test('an existing form works after signing in on iCloud', async ({
    extension,
    context,
  }) => {
    const { website, account } = extension;
    await email(website).click();
    await expect(button(website, /Please sign-in/)).toBeDisabled();
    expect(account.generated).toBe(0);
    await email(website).blur();
    expect(await webAuth(context, 'accountLogin')).toBe(200);
    await expect(
      (await extension.openPopup()).getByText(suggestion)
    ).toBeVisible();
    await email(website).click();
    await expect(button(website, suggestion)).toBeEnabled();
  });

  test('failed login leaves the popup signed out until a successful login', async ({
    extension,
    context,
  }) => {
    extension.account.rejectLogin = true;
    expect(await webAuth(context, 'accountLogin')).toBe(403);
    const popup = await extension.openPopup();
    await expect(
      popup.getByText('Sign in to iCloud', { exact: true })
    ).toBeVisible();
    expect(extension.account.generated).toBe(0);
    await popup.close();
    extension.account.rejectLogin = false;
    expect(await webAuth(context, 'accountLogin')).toBe(200);
    await expect(
      (await extension.openPopup()).getByText(suggestion)
    ).toBeVisible();
  });
});

test('a web sign-out and subsequent iCloud login update the extension', async ({
  extension,
  context,
}) => {
  expect(await webAuth(context, 'logout')).toBe(200);
  const worker = context.serviceWorkers()[0];
  const signedIn = () =>
    worker.evaluate(
      async () => !!(await chrome.storage.local.get('clientState')).clientState
    );
  await expect.poll(signedIn).toBe(false);
  const first = await extension.openPopup();
  await expect(
    first.getByText('Sign in to iCloud', { exact: true })
  ).toBeVisible();
  await first.close();
  expect(await webAuth(context, 'accountLogin')).toBe(200);
  await expect.poll(signedIn).toBe(true);
  const next = await extension.openPopup();
  await expect(next.getByText(suggestion)).toBeVisible();
});

test('known bug: a failed web logout signs the extension out', async ({
  extension,
  context,
}) => {
  extension.account.rejectLogout = true;
  expect(await webAuth(context, 'logout')).toBe(503);
  expect(extension.account.expired).toBe(false);
  await email(extension.website).click();
  await expect(
    button(extension.website, 'Please sign-in to iCloud')
  ).toBeDisabled();
});

test('expiry between generation and reservation leaves the field empty and allows a fresh login', async ({
  extension,
  context,
}) => {
  const { website, account } = extension;
  await email(website).click();
  await expect(button(website, suggestion)).toBeEnabled();
  account.expired = true;
  await button(website, suggestion).click();
  await expect(button(website, /401|sign-in/)).toBeDisabled();
  await expect(email(website)).toHaveValue('');
  expect(account.emails).toHaveLength(2);
  await email(website).blur();
  expect(await webAuth(context, 'accountLogin')).toBe(200);
  await email(website).click();
  await button(website, suggestion).click();
  await expect(email(website)).toHaveValue(suggestion);
  expect(account.emails).toHaveLength(3);
});

test('worker can restart before generation and again before reservation', async ({
  extension,
  context,
}) => {
  const { website, account } = extension;
  await stopWorker(context);
  await email(website).click();
  await expect(button(website, suggestion)).toBeEnabled();
  await stopWorker(context);
  await button(website, suggestion).click();
  await expect(email(website)).toHaveValue(suggestion);
  expect(account.generated).toBe(1);
  expect(account.reservations).toBe(1);
});

test('a restarted worker stays signed out and wakes on web login', async ({
  context,
  extension,
}) => {
  expect(await webAuth(context, 'logout')).toBe(200);
  const popup = await extension.openPopup();
  await expect(
    popup.getByText('Sign in to iCloud', { exact: true })
  ).toBeVisible();
  await stopWorker(context);
  await email(extension.website).click();
  await expect(button(extension.website, /Please sign-in/)).toBeDisabled();
  await stopWorker(context);
  expect(await webAuth(context, 'accountLogin')).toBe(200);
  await expect(
    (await extension.openPopup()).getByText(suggestion)
  ).toBeVisible();
});

test('an unpacked extension update preserves preferences and manager without reopening the guide', async ({
  extension,
  context,
}) => {
  const options = await extension.openOptions();
  await options.getByLabel('Button', { exact: true }).uncheck();
  await options.reload();
  await expect(options.getByLabel('Button', { exact: true })).not.toBeChecked();
  await options.close();
  const manager = await openManager(extension);
  await expect(button(manager, 'Travel')).toBeVisible();
  await manager.close();
  const { id, version } = await updateExtension(context);
  const reopened = await extension.openPopup();
  expect(await reopened.evaluate(() => chrome.runtime.id)).toBe(id);
  expect(
    await reopened.evaluate(() => chrome.runtime.getManifest().version)
  ).toBe(version);
  await expect(button(reopened, 'Travel')).toBeVisible();
  await expect(
    (await extension.openOptions()).getByLabel('Button', { exact: true })
  ).not.toBeChecked();
  expect(context.pages().some((p) => p.url().endsWith('/userguide.html'))).toBe(
    false
  );
});

async function otherTab(context: BrowserContext) {
  const other = await context.newPage();
  await other.goto('https://news.test/');
  await other.bringToFront();
  return other;
}

for (const step of ['generation', 'reservation'] as const) {
  test(`known bug: switching tabs during ${step} sends the response to the new tab`, async ({
    extension,
    context,
  }) => {
    const { website, account } = extension;
    const reserve = step === 'reservation';
    account.pauseNext(step);
    await email(website).click();
    if (reserve) await button(website, suggestion).click();
    await expect
      .poll(() => (reserve ? account.reservations : account.generated))
      .toBe(1);
    const other = await otherTab(context);
    const originalCount = await countMessages(website);
    const otherCount = await countMessages(other);
    account.resume();
    await expect.poll(otherCount).toBe(1);
    expect(await originalCount()).toBe(0);
    await expect(email(other)).toHaveValue('');
    await expect(other.getByRole('button')).toHaveCount(0);
    if (reserve) expect(account.emails.at(-1)?.label).toBe('shop.test');
    await expect(button(website, /Loading/)).toBeDisabled();
    await expect(email(website)).toHaveValue('');
  });
}

test('two tabs can finish simultaneous requests in reverse order', async ({
  extension,
  context,
}) => {
  const { website, account } = extension;
  account.suggestions = [suggestion, second];
  account.pauseNext('generation');
  await email(website).click();
  await expect.poll(() => account.generated).toBe(1);
  const other = await otherTab(context);
  await email(other).click();
  await button(other, second).click();
  await expect(email(other)).toHaveValue(second);
  await website.bringToFront();
  account.resume();
  await button(website, suggestion).click();
  await expect(email(website)).toHaveValue(suggestion);
  expect(account.emails.slice(2).map((a) => [a.label, a.hme])).toEqual([
    ['news.test', second],
    ['shop.test', suggestion],
  ]);
});
