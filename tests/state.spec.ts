import { expect, type BrowserContext, type Page } from '@playwright/test';
import { updateExtension } from './native';
import { appendToForm, test, openManager, webAuth } from './extension';
import { suggestion } from './mock';
import { stopWorker, countMessages } from './worker';
import { selectMenu, useContextMenu, menuOnly } from './contextMenu';

const email = (page: Page) => page.getByLabel('Email', { exact: true });
const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name });
const second = 'violet@example.test';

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

test('a failed web logout keeps the existing session usable', async ({
  extension,
  context,
}) => {
  extension.account.rejectLogout = true;
  expect(await webAuth(context, 'logout')).toBe(503);
  expect(extension.account.expired).toBe(false);
  await email(extension.website).click();
  const response = extension.website.getByRole('button');
  await expect.poll(() => response.textContent()).toMatch(/Please sign-in|@/);
  const text = await response.textContent();
  expect([suggestion, 'Please sign-in to iCloud']).toContain(text);
  if (text === suggestion) await expect(response).toBeEnabled();
  else await expect(response).toBeDisabled();
  test.fail(
    true,
    'A failed web logout clears the session just like a successful one.'
  );
  expect(text).toBe(suggestion);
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
  test(`switching tabs during ${step} sends the response to the originating form`, async ({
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
    await expect
      .poll(async () => (await originalCount()) + (await otherCount()))
      .toBe(1);
    await expect(email(other)).toHaveValue('');
    await expect(other.getByRole('button')).toHaveCount(0);
    if (reserve) expect(account.emails.at(-1)?.label).toBe('shop.test');
    const misrouted = await otherCount();
    if (misrouted) {
      await expect(button(website, /Loading/)).toBeDisabled();
      await expect(email(website)).toHaveValue('');
    } else if (reserve) {
      await expect(email(website)).toHaveValue(suggestion);
    } else {
      await expect(button(website, suggestion)).toBeEnabled();
    }
    test.fail(
      true,
      'The worker sends the response to the currently active tab.'
    );
    expect(misrouted).toBe(0);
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

test('blurring before generation completes keeps the suggestion dismissed', async ({
  extension,
}) => {
  const { website, account } = extension;
  const received = await countMessages(website);
  account.pauseNext('generation');
  await email(website).click();
  await expect.poll(() => account.generated).toBe(1);
  await email(website).blur();
  account.resume();
  await expect.poll(received).toBe(1);
  await expect(website.getByRole('button')).toHaveCount(0);
  await expect(email(website)).toHaveValue('');
  expect(account.reservations).toBe(0);
});

test('rapid refocus keeps the newer suggestion when an older response arrives last', async ({
  extension,
}) => {
  const { website, account } = extension;
  const received = await countMessages(website);
  account.suggestions = [suggestion, second];
  account.pauseNext('generation');
  await email(website).click();
  await expect.poll(() => account.generated).toBe(1);
  await email(website).blur();
  await email(website).click();
  await expect(button(website, second)).toBeEnabled();
  account.resume();
  await expect.poll(received).toBe(2);
  await expect(website.getByRole('button')).toHaveCount(1);
  const visible = await website.getByRole('button').textContent();
  expect([suggestion, second]).toContain(visible);
  test.fail(
    true,
    'Reusing the button ID lets stale responses overwrite newer suggestions.'
  );
  expect(visible).toBe(second);
});

test('refocusing a filled input leaves the alias intact without another suggestion', async ({
  extension,
}) => {
  const { website, account } = extension;
  await email(website).click();
  await button(website, suggestion).click();
  await expect(email(website)).toHaveValue(suggestion);
  await email(website).blur();
  await email(website).click();
  await expect(email(website)).toBeFocused();
  await expect(email(website)).toHaveValue(suggestion);
  await expect(website.getByRole('button')).toHaveCount(0);
  expect(account.generated).toBe(1);
});

test.describe('context menu focus', () => {
  useContextMenu();
  test('moving focus during reservation never overwrites another field', async ({
    extension,
    menuDisplay,
  }) => {
    const { website, account } = extension;
    await menuOnly(extension);
    await appendToForm(website, '<label>Name<input value="Alex"></label>');
    account.pauseNext('reservation');
    await selectMenu(email(website), menuDisplay);
    await expect.poll(() => account.reservations).toBe(1);
    await expect(email(website)).toHaveValue(/Loading/);
    const received = await countMessages(website);
    const name = website.getByLabel('Name');
    await name.click();
    await expect(name).toBeFocused();
    account.resume();
    await expect.poll(received).toBe(1);
    expect(account.emails.at(-1)?.hme).toBe(suggestion);
    const value = await name.inputValue();
    expect(['Alex', suggestion]).toContain(value);
    test.fail(
      true,
      'The content script writes the result to the newly focused field.'
    );
    expect(value).toBe('Alex');
  });
});

test('a standalone email input inserted into an existing form supports autofill', async ({
  extension,
}) => {
  const { website } = extension;
  await appendToForm(website, '<input type="email" aria-label="Backup">');
  const target = website.getByLabel('Backup');
  await target.click();
  await expect(target).toBeFocused();
  const count = await website.getByRole('button').count();
  if (count) await expect(button(website, suggestion)).toBeEnabled();
  test.fail(
    true,
    'The mutation observer searches descendants only and misses a directly added input.'
  );
  expect(count).toBe(1);
});

test('removing one of two identical inputs leaves the surviving input usable', async ({
  extension,
}) => {
  const { website } = extension;
  await appendToForm(
    website,
    '<section><input type="email"></section><section><input type="email"></section>'
  );
  await website
    .locator('section')
    .first()
    .evaluate((e) => e.remove());
  const target = website.locator('section input');
  await target.click();
  await expect(target).toBeFocused();
  const count = await website.getByRole('button').count();
  if (count) await expect(button(website, suggestion)).toBeEnabled();
  test.fail(
    true,
    'Identical controls share one registration and removing the first loses the second.'
  );
  expect(count).toBe(1);
});

test('repeatedly detaching and reattaching a form produces one request and one reservation', async ({
  extension,
}) => {
  const { website, account } = extension;
  await website.locator('form').evaluate(async (form) => {
    for (let i = 0; i < 3; i++) {
      form.remove();
      await Promise.resolve();
      document.body.append(form);
      await Promise.resolve();
    }
  });
  await email(website).click();
  await button(website, suggestion).click();
  await expect(email(website)).toHaveValue(suggestion);
  expect([account.generated, account.reservations]).toEqual([1, 1]);
});

test('removing a form during reservation never fills its replacement', async ({
  extension,
}) => {
  const { website, account } = extension;
  const received = await countMessages(website);
  account.pauseNext('reservation');
  account.suggestions = [suggestion, second];
  await email(website).click();
  await button(website, suggestion).click();
  await expect.poll(() => account.reservations).toBe(1);
  await website.locator('form').evaluate((form) => {
    form.remove();
    document.body.insertAdjacentHTML(
      'beforeend',
      '<form><label>New<input type="email"></label></form>'
    );
  });
  const replacement = website.getByLabel('New');
  await replacement.click();
  await expect(button(website, second)).toBeEnabled();
  account.resume();
  await expect.poll(received).toBe(3);
  await expect(replacement).toHaveValue('');
  await expect(button(website, second)).toBeEnabled();
  expect(account.emails.at(-1)?.hme).toBe(suggestion);
});
